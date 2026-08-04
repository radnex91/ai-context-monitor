import { BaseProvider } from '../base-provider';
import type { ProviderCapabilities, ProviderSnapshot } from '../../types/provider';
import type { ContextUsage, ModelInfo } from '../../types/context';
import type { MemoryMetrics } from '../../types/metrics';
import { Settings } from '../../core/settings';

interface OllamaProcessResponse {
  models?: Array<{
    name: string;
    model?: string;
    size?: number;
    size_vram?: number;
    details?: { parameter_size?: string; family?: string };
    keep_alive?: number | string;
    expires_at?: string;
    context?: number;
  }>;
}

interface OllamaTagsResponse {
  models?: Array<{
    name: string;
    size?: number;
    details?: { parameter_size?: string; family?: string; format?: string };
  }>;
}

const DEFAULT_CONTEXT = 8192;

export class OllamaProvider extends BaseProvider {
  readonly id = 'ollama';
  readonly displayName = 'Ollama';

  private readonly settings: Settings;
  private baseUrl = 'http://127.0.0.1:11434';
  private lastLoadedModel: ModelInfo | null = null;
  private lastMemory: MemoryMetrics | undefined;

  constructor(settings: Settings) {
    super();
    this.settings = settings;
  }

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
    this.baseUrl = this.settings.ollama.baseUrl;
    try {
      await this.fetchJson<OllamaTagsResponse>('/api/tags');
      this.active = true;
    } catch {
      this.active = false;
    }
  }

  private async fetchJson<T>(endpoint: string, init?: RequestInit): Promise<T> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2000);
    try {
      const response = await fetch(`${this.baseUrl}${endpoint}`, {
        ...init,
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
      });
      if (!response.ok) {
        throw new Error(`Ollama ${endpoint} → HTTP ${response.status}`);
      }
      return (await response.json()) as T;
    } finally {
      clearTimeout(timeout);
    }
  }

  async getActiveModel(): Promise<ModelInfo | null> {
    try {
      const ps = await this.fetchJson<OllamaProcessResponse>('/api/ps');
      const loaded = ps.models?.[0];
      if (!loaded) {
        this.lastLoadedModel = null;
        return null;
      }
      const model: ModelInfo = {
        id: loaded.name,
        displayName: loaded.name,
        provider: this.displayName,
        contextLength: loaded.context ?? DEFAULT_CONTEXT,
        keepAlive:
          typeof loaded.keep_alive === 'number'
            ? `${loaded.keep_alive}s`
            : String(loaded.keep_alive ?? ''),
      };
      this.lastLoadedModel = model;
      return model;
    } catch {
      return this.lastLoadedModel;
    }
  }

  async getContextUsage(): Promise<ContextUsage | null> {
    try {
      const ps = await this.fetchJson<OllamaProcessResponse>('/api/ps');
      const loaded = ps.models?.[0];
      if (!loaded) {
        return null;
      }
      const maxTokens = loaded.context ?? DEFAULT_CONTEXT;
      const sizeMB = loaded.size ? Math.round(loaded.size / (1024 * 1024)) : 0;
      const vramMB = loaded.size_vram ? Math.round(loaded.size_vram / (1024 * 1024)) : undefined;

      this.lastMemory = {
        ramUsedMB: vramMB === undefined ? sizeMB : 0,
        ramTotalMB: 0,
        ramPercent: 0,
        vramUsedMB: vramMB,
        vramTotalMB: vramMB,
        vramPercent: vramMB === undefined ? undefined : 100,
      };

      return {
        usedTokens: 0,
        maxTokens,
        percentage: 0,
        remainingTokens: maxTokens,
      };
    } catch {
      return null;
    }
  }

  async getMemoryMetrics(): Promise<MemoryMetrics | undefined> {
    await this.getContextUsage();
    return this.lastMemory;
  }

  async getSnapshot(): Promise<ProviderSnapshot> {
    const [model, usage] = await Promise.all([this.getActiveModel(), this.getContextUsage()]);
    return {
      providerId: this.id,
      model: model ?? undefined,
      context: usage ?? undefined,
      memory: this.lastMemory,
      status: { state: this.active ? 'idle' : 'error' },
    };
  }
}
