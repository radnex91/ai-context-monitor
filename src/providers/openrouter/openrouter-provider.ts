import { BaseProvider } from '../base-provider';
import type { ProviderCapabilities, ProviderSnapshot } from '../../types/provider';
import type { ContextUsage, ModelInfo } from '../../types/context';

interface OpenRouterModelsResponse {
  data?: Array<{ id: string; context_length?: number; name?: string }>;
}

function apiKey(): string | undefined {
  return process.env.OPENROUTER_API_KEY;
}

export class OpenRouterProvider extends BaseProvider {
  readonly id = 'openrouter';
  readonly displayName = 'OpenRouter';

  private baseUrl = 'https://openrouter.ai/api/v1';

  get capabilities(): ProviderCapabilities {
    return {
      canCompact: false,
      canSummarize: false,
      canCheckpoint: false,
      canBlockSend: false,
      nativeContext: false,
    };
  }

  async activate(): Promise<void> {
    this.active = Boolean(apiKey());
  }

  private async fetchModels(): Promise<OpenRouterModelsResponse | null> {
    const key = apiKey();
    if (!key) {
      return null;
    }
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);
      try {
        const response = await fetch(`${this.baseUrl}/models`, {
          headers: { Authorization: `Bearer ${key}` },
          signal: controller.signal,
        });
        if (!response.ok) {
          return null;
        }
        return (await response.json()) as OpenRouterModelsResponse;
      } finally {
        clearTimeout(timeout);
      }
    } catch {
      return null;
    }
  }

  async getActiveModel(): Promise<ModelInfo | null> {
    const models = await this.fetchModels();
    const first = models?.data?.[0];
    if (!first) {
      return null;
    }
    return {
      id: first.id,
      displayName: first.name ?? first.id,
      provider: this.displayName,
      maxContextTokens: first.context_length,
    };
  }

  async getContextUsage(): Promise<ContextUsage | null> {
    const model = await this.getActiveModel();
    if (!model) {
      return null;
    }
    const maxTokens = model.maxContextTokens ?? 128_000;
    return {
      usedTokens: 0,
      maxTokens,
      percentage: 0,
      remainingTokens: maxTokens,
    };
  }

  async getSnapshot(): Promise<ProviderSnapshot> {
    const [model, usage] = await Promise.all([this.getActiveModel(), this.getContextUsage()]);
    return {
      providerId: this.id,
      model: model ?? undefined,
      context: usage ?? undefined,
      status: { state: this.active ? 'idle' : 'error' },
    };
  }
}
