import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { BaseProvider } from '../base-provider';
import type { ProviderCapabilities, ProviderSnapshot } from '../../types/provider';
import type { ContextUsage, ModelInfo } from '../../types/context';

interface ClaudeSessionMessage {
  message?: {
    usage?: {
      input_tokens?: number;
      output_tokens?: number;
      cache_creation_input_tokens?: number;
      cache_read_input_tokens?: number;
    };
    model?: string;
  };
}

function claudeDataDir(): string {
  const homedir = os.homedir();
  if (process.platform === 'win32' && process.env.USERPROFILE) {
    return path.join(process.env.USERPROFILE, '.claude');
  }
  return path.join(homedir, '.claude');
}

export class ClaudeCodeProvider extends BaseProvider {
  readonly id = 'claude';
  readonly displayName = 'Claude Code';

  private dataDir: string | undefined;

  constructor() {
    super();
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
    const dir = claudeDataDir();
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
    const projectsDir = path.join(this.dataDir, 'projects');
    const files: string[] = [];
    const walk = (dir: string): void => {
      try {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            walk(full);
          } else if (entry.isFile() && entry.name.endsWith('.jsonl')) {
            files.push(full);
          }
        }
      } catch {
        // ignore
      }
    };
    try {
      if (fs.statSync(projectsDir).isDirectory()) {
        walk(projectsDir);
      }
    } catch {
      // pas encore de sessions
    }
    return files;
  }

  private readSessionUsage(file: string): {
    inputTokens: number;
    outputTokens: number;
    model?: string;
  } {
    let inputTokens = 0;
    let outputTokens = 0;
    let model: string | undefined;
    try {
      const lines = fs.readFileSync(file, 'utf-8').split('\n');
      for (const line of lines) {
        if (!line.trim()) {
          continue;
        }
        try {
          const entry = JSON.parse(line) as ClaudeSessionMessage;
          if (entry.message?.usage) {
            const usage = entry.message.usage;
            inputTokens += usage.input_tokens ?? 0;
            inputTokens += usage.cache_creation_input_tokens ?? 0;
            inputTokens += usage.cache_read_input_tokens ?? 0;
            outputTokens += usage.output_tokens ?? 0;
          }
          if (entry.message?.model) {
            model = entry.message.model;
          }
        } catch {
          // ligne non JSON
        }
      }
    } catch {
      // fichier illisible
    }
    return { inputTokens, outputTokens, model };
  }

  private latestSession():
    | { file: string; usage: { inputTokens: number; outputTokens: number; model?: string } }
    | undefined {
    const files = this.findSessionFiles();
    if (files.length === 0) {
      return undefined;
    }
    const latest = files
      .map((file) => ({ file, mtime: fs.statSync(file).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime)[0];
    return { file: latest.file, usage: this.readSessionUsage(latest.file) };
  }

  async getActiveModel(): Promise<ModelInfo | null> {
    const session = this.latestSession();
    if (!session) {
      return null;
    }
    const modelId = session.usage.model ?? 'claude-unknown';
    return {
      id: modelId,
      displayName: modelId,
      provider: this.displayName,
    };
  }

  async getContextUsage(): Promise<ContextUsage | null> {
    const session = this.latestSession();
    if (!session) {
      return null;
    }
    const maxTokens = 200_000;
    const usedTokens = Math.min(maxTokens, session.usage.inputTokens);
    return {
      usedTokens,
      maxTokens,
      percentage: Math.min(100, (usedTokens / maxTokens) * 100),
      remainingTokens: Math.max(0, maxTokens - usedTokens),
    };
  }

  async requestSummary(): Promise<string | null> {
    const session = this.latestSession();
    if (!session) {
      return null;
    }
    try {
      const summaryPath = session.file.replace(/\.jsonl$/, '.md');
      if (fs.existsSync(summaryPath)) {
        const content = fs.readFileSync(summaryPath, 'utf-8');
        const match = content.match(/<summary>([\s\S]*?)<\/summary>/);
        return match?.[1]?.trim() ?? null;
      }
    } catch {
      // pas de résumé disponible
    }
    return null;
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
