import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { BaseProvider } from '../base-provider';
import type { ProviderCapabilities, ProviderSnapshot } from '../../types/provider';
import type { ContextUsage, ModelInfo } from '../../types/context';
import { TokenCounter } from '../../services/token-counter';

interface ContinueSessionChatMessage {
  content?: string | Array<{ text?: string }>;
  role?: string;
}

interface ContinueSession {
  sessionId?: string;
  title?: string;
  model?: { title?: string; model?: string };
  chat?: Array<{ message?: ContinueSessionChatMessage }>;
}

function continueDataDir(): string {
  const homedir = os.homedir();
  if (process.platform === 'win32' && process.env.USERPROFILE) {
    return path.join(process.env.USERPROFILE, '.continue');
  }
  return path.join(homedir, '.continue');
}

export class ContinueProvider extends BaseProvider {
  readonly id = 'continue';
  readonly displayName = 'Continue';

  private dataDir: string | undefined;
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
    const dir = continueDataDir();
    try {
      if (fs.statSync(dir).isDirectory()) {
        this.dataDir = dir;
        this.active = true;
      }
    } catch {
      this.active = false;
    }
  }

  private findSessionFiles(): string[] {
    if (!this.dataDir) {
      return [];
    }
    const sessionsDir = path.join(this.dataDir, 'sessions');
    const files: string[] = [];
    const walk = (dir: string): void => {
      try {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            walk(full);
          } else if (entry.isFile() && entry.name.endsWith('.json')) {
            files.push(full);
          }
        }
      } catch {
        // ignore
      }
    };
    walk(sessionsDir);
    return files;
  }

  private latestSession(): { path: string; session: ContinueSession } | undefined {
    const files = this.findSessionFiles();
    if (files.length === 0) {
      return undefined;
    }
    const latest = files
      .map((file) => ({ file, mtime: fs.statSync(file).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime)[0];
    try {
      const session = JSON.parse(fs.readFileSync(latest.file, 'utf-8')) as ContinueSession;
      return { path: latest.file, session };
    } catch {
      return undefined;
    }
  }

  private sessionText(session: ContinueSession): string {
    const parts: string[] = [];
    for (const item of session.chat ?? []) {
      const content = item.message?.content;
      if (typeof content === 'string') {
        parts.push(content);
      } else if (Array.isArray(content)) {
        for (const part of content) {
          if (part.text) {
            parts.push(part.text);
          }
        }
      }
    }
    return parts.join('\n');
  }

  async getActiveModel(): Promise<ModelInfo | null> {
    const latest = this.latestSession();
    if (!latest) {
      return null;
    }
    const modelTitle = latest.session.model?.title ?? latest.session.model?.model ?? 'unknown';
    return {
      id: modelTitle,
      displayName: modelTitle,
      provider: this.displayName,
    };
  }

  async getContextUsage(): Promise<ContextUsage | null> {
    const latest = this.latestSession();
    if (!latest) {
      return null;
    }
    const usedTokens = this.tokenCounter.estimate(this.sessionText(latest.session));
    const maxTokens = 128_000;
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
