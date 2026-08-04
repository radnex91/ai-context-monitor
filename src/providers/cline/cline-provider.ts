import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { BaseProvider } from '../base-provider';
import type { ProviderCapabilities, ProviderSnapshot } from '../../types/provider';
import type { ContextUsage, ModelInfo } from '../../types/context';
import { TokenCounter } from '../../services/token-counter';

interface ClineConversationMeta {
  cwd?: string;
  conversationHistory?: string[];
}

interface ClineTaskState {
  model?: string;
  task?: string;
  conversationHistory?: string[];
}

function possibleConfigDirs(): string[] {
  const candidates: string[] = [];
  const homedir = os.homedir();
  candidates.push(path.join(homedir, '.config', 'cline'));
  if (process.platform === 'win32' && process.env.APPDATA) {
    candidates.push(path.join(process.env.APPDATA, 'cline'));
  }
  if (process.platform === 'darwin') {
    candidates.push(path.join(homedir, 'Library', 'Application Support', 'Cline'));
  }
  return candidates;
}

export class ClineProvider extends BaseProvider {
  readonly id = 'cline';
  readonly displayName = 'Cline';

  private configDir: string | undefined;
  private readonly tokenCounter: TokenCounter;

  constructor(tokenCounter: TokenCounter) {
    super();
    this.tokenCounter = tokenCounter;
  }

  get capabilities(): ProviderCapabilities {
    return {
      canCompact: true,
      canSummarize: true,
      canCheckpoint: true,
      canBlockSend: false,
      nativeContext: false,
    };
  }

  async activate(): Promise<void> {
    for (const dir of possibleConfigDirs()) {
      try {
        const stats = fs.statSync(dir);
        if (stats.isDirectory()) {
          this.configDir = dir;
          this.active = true;
          return;
        }
      } catch {
        // essayer le répertoire suivant
      }
    }
    this.active = false;
  }

  private findStateFiles(): string[] {
    if (!this.configDir) {
      return [];
    }
    const tasksDir = path.join(this.configDir, 'tasks');
    try {
      return fs
        .readdirSync(tasksDir)
        .filter((name) => name.endsWith('.json'))
        .map((name) => path.join(tasksDir, name))
        .filter((file) => {
          try {
            const stats = fs.statSync(file);
            return stats.size > 0;
          } catch {
            return false;
          }
        });
    } catch {
      return [];
    }
  }

  private readMeta(): ClineConversationMeta | undefined {
    if (!this.configDir) {
      return undefined;
    }
    const metaPath = path.join(this.configDir, 'conversation-meta.json');
    try {
      return JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as ClineConversationMeta;
    } catch {
      return undefined;
    }
  }

  private estimateUsageFromFiles(files: string[]): ContextUsage | null {
    if (files.length === 0) {
      return null;
    }
    const latest = files
      .map((file) => ({ file, mtime: fs.statSync(file).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime)[0];

    try {
      const raw = fs.readFileSync(latest.file, 'utf-8');
      const state = JSON.parse(raw) as ClineTaskState;
      const text = [state.task, ...(state.conversationHistory ?? [])].filter(Boolean).join('\n');
      const usedTokens = this.tokenCounter.estimate(text);
      const maxTokens = state.model?.toLowerCase().includes('claude') ? 200_000 : 128_000;
      return {
        usedTokens,
        maxTokens,
        percentage: Math.min(100, (usedTokens / maxTokens) * 100),
        remainingTokens: Math.max(0, maxTokens - usedTokens),
      };
    } catch {
      return null;
    }
  }

  async getActiveModel(): Promise<ModelInfo | null> {
    const meta = this.readMeta();
    const files = this.findStateFiles();
    if (files.length === 0) {
      return null;
    }
    const latest = files
      .map((file) => ({ file, mtime: fs.statSync(file).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime)[0];
    try {
      const state = JSON.parse(fs.readFileSync(latest.file, 'utf-8')) as ClineTaskState;
      const modelId = state.model ?? meta?.cwd ?? 'unknown';
      return {
        id: modelId,
        displayName: modelId,
        provider: this.displayName,
      };
    } catch {
      return null;
    }
  }

  async getContextUsage(): Promise<ContextUsage | null> {
    return this.estimateUsageFromFiles(this.findStateFiles());
  }

  async getSnapshot(): Promise<ProviderSnapshot> {
    const usage = await this.getContextUsage();
    const model = await this.getActiveModel();
    return {
      providerId: this.id,
      context: usage ?? undefined,
      model: model ?? undefined,
      status: { state: this.active ? 'idle' : 'error' },
    };
  }
}
