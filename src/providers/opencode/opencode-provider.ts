import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { BaseProvider } from '../base-provider';
import type { ProviderCapabilities, ProviderSnapshot } from '../../types/provider';
import type { ContextUsage, ModelInfo } from '../../types/context';

const execFileAsync = promisify(execFile);

interface OpenCodeSessionRow {
  model?: string;
  tokens_input?: number;
  tokens_output?: number;
  tokens_cache_read?: number;
  tokens_cache_write?: number;
  tokens_reasoning?: number;
  cost?: number;
  title?: string;
  directory?: string;
  agent?: string;
  time_updated?: string;
}

interface OpenCodeModelRef {
  id?: string;
  providerID?: string;
  variant?: string;
}

interface OpenCodeDb {
  getLatestSession(): Promise<OpenCodeSessionRow | undefined>;
}

function opencodeDataDir(): string {
  const home = os.homedir();
  if (process.platform === 'win32' && process.env.USERPROFILE) {
    return path.join(process.env.USERPROFILE, '.local', 'share', 'opencode');
  }
  if (process.env.XDG_DATA_HOME) {
    return path.join(process.env.XDG_DATA_HOME, 'opencode');
  }
  return path.join(home, '.local', 'share', 'opencode');
}

function parseModel(raw: string | undefined): OpenCodeModelRef | undefined {
  if (!raw) {
    return undefined;
  }
  try {
    return JSON.parse(raw) as OpenCodeModelRef;
  } catch {
    return undefined;
  }
}

const LATEST_SESSION_SQL =
  'SELECT model, tokens_input, tokens_output, tokens_cache_read, ' +
  'tokens_cache_write, tokens_reasoning, cost, title, directory, agent, time_updated ' +
  'FROM session ORDER BY time_updated DESC LIMIT 1';

function createSqliteDb(file: string): OpenCodeDb | undefined {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { DatabaseSync } = require('node:sqlite') as {
      DatabaseSync: new (
        file: string,
        options?: { readOnly?: boolean }
      ) => {
        prepare(sql: string): { get(...params: unknown[]): unknown };
        close(): void;
      };
    };
    const db = new DatabaseSync(file, { readOnly: true });
    return {
      async getLatestSession(): Promise<OpenCodeSessionRow | undefined> {
        try {
          return db.prepare(LATEST_SESSION_SQL).get() as OpenCodeSessionRow | undefined;
        } catch {
          return undefined;
        }
      },
    };
  } catch {
    return undefined;
  }
}

async function createCliDb(): Promise<OpenCodeDb | undefined> {
  return {
    async getLatestSession(): Promise<OpenCodeSessionRow | undefined> {
      try {
        const { stdout } = await execFileAsync(
          'opencode',
          ['db', LATEST_SESSION_SQL, '--format', 'json'],
          {
            timeout: 10_000,
            windowsHide: true,
          }
        );
        const rows = JSON.parse(stdout) as OpenCodeSessionRow[];
        return rows[0];
      } catch {
        return undefined;
      }
    },
  };
}

export class OpenCodeProvider extends BaseProvider {
  readonly id = 'opencode';
  readonly displayName = 'opencode';

  private db: OpenCodeDb | undefined;

  get capabilities(): ProviderCapabilities {
    return {
      canCompact: false,
      canSummarize: false,
      canCheckpoint: false,
      canBlockSend: false,
      nativeContext: true,
    };
  }

  async activate(): Promise<void> {
    const dir = opencodeDataDir();
    try {
      if (fs.statSync(dir).isDirectory()) {
        const dbFile = path.join(dir, 'opencode.db');
        if (fs.existsSync(dbFile)) {
          this.db = createSqliteDb(dbFile) ?? (await createCliDb());
          this.active = this.db !== undefined;
        }
      }
    } catch {
      this.active = false;
    }
  }

  override async deactivate(): Promise<void> {
    await super.deactivate();
    this.db = undefined;
  }

  private async getLatestSession(): Promise<OpenCodeSessionRow | undefined> {
    if (!this.db) {
      return undefined;
    }
    return await this.db.getLatestSession();
  }

  async getActiveModel(): Promise<ModelInfo | null> {
    const session = await this.getLatestSession();
    if (!session) {
      return null;
    }
    const ref = parseModel(session.model);
    const modelId = ref?.id ?? session.model ?? 'unknown';
    const providerName = ref?.providerID ? `opencode (${ref.providerID})` : 'opencode';
    const variant = ref?.variant ? ` [${ref.variant}]` : '';
    return {
      id: modelId,
      displayName: `${modelId}${variant}`,
      provider: providerName,
    };
  }

  async getContextUsage(): Promise<ContextUsage | null> {
    const session = await this.getLatestSession();
    if (!session) {
      return null;
    }
    const maxTokens = 200_000;
    const input = session.tokens_input ?? 0;
    const cacheRead = session.tokens_cache_read ?? 0;
    const reasoning = session.tokens_reasoning ?? 0;
    const usedTokens = Math.min(maxTokens, input + cacheRead + reasoning);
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
