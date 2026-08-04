import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { BaseProvider } from '../base-provider';
import type { ProviderCapabilities, ProviderSnapshot } from '../../types/provider';
import type { ContextUsage, ModelInfo } from '../../types/context';
import { TokenCounter } from '../../services/token-counter';

interface RooTaskState {
  model?: string;
  task?: string;
  conversationHistory?: string[];
}

function possibleConfigDirs(): string[] {
  const candidates: string[] = [];
  const homedir = os.homedir();
  candidates.push(path.join(homedir, '.config', 'Roo-Code'));
  if (process.platform === 'win32' && process.env.APPDATA) {
    candidates.push(path.join(process.env.APPDATA, 'Roo-Code'));
  }
  if (process.platform === 'darwin') {
    candidates.push(path.join(homedir, 'Library', 'Application Support', 'Roo-Code'));
  }
  return candidates;
}

export class RooProvider extends BaseProvider {
  readonly id = 'roo';
  readonly displayName = 'Roo Code';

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
        if (fs.statSync(dir).isDirectory()) {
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
            return fs.statSync(file).size > 0;
          } catch {
            return false;
          }
        });
    } catch {
      return [];
    }
  }

  private latestTask(): { file: string; state: RooTaskState } | undefined {
    const files = this.findStateFiles();
    if (files.length === 0) {
      return undefined;
    }
    const latest = files
      .map((file) => ({ file, mtime: fs.statSync(file).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime)[0];
    try {
      const state = JSON.parse(fs.readFileSync(latest.file, 'utf-8')) as RooTaskState;
      return { file: latest.file, state };
    } catch {
      return undefined;
    }
  }

  async getActiveModel(): Promise<ModelInfo | null> {
    const task = this.latestTask();
    if (!task) {
      return null;
    }
    const modelId = task.state.model ?? 'unknown';
    return {
      id: modelId,
      displayName: modelId,
      provider: this.displayName,
    };
  }

  async getContextUsage(): Promise<ContextUsage | null> {
    const task = this.latestTask();
    if (!task) {
      return null;
    }
    const text = [task.state.task, ...(task.state.conversationHistory ?? [])]
      .filter(Boolean)
      .join('\n');
    const usedTokens = this.tokenCounter.estimate(text);
    const maxTokens = task.state.model?.toLowerCase().includes('claude') ? 200_000 : 128_000;
    return {
      usedTokens,
      maxTokens,
      percentage: Math.min(100, (usedTokens / maxTokens) * 100),
      remainingTokens: Math.max(0, maxTokens - usedTokens),
    };
  }

  async getSnapshot(): Promise<ProviderSnapshot> {
    const [usage, model] = await Promise.all([this.getContextUsage(), this.getActiveModel()]);
    return {
      providerId: this.id,
      context: usage ?? undefined,
      model: model ?? undefined,
      status: { state: this.active ? 'idle' : 'error' },
    };
  }
}
