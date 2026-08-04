import { BaseProvider } from '../base-provider';
import type { ProviderCapabilities, ProviderSnapshot } from '../../types/provider';
import type { ContextUsage, ModelInfo } from '../../types/context';

interface AnthropicModelsResponse {
  data?: Array<{ id: string; display_name?: string }>;
}

function apiKey(): string | undefined {
  return process.env.ANTHROPIC_API_KEY;
}

export class AnthropicProvider extends BaseProvider {
  readonly id = 'anthropic';
  readonly displayName = 'Anthropic';

  private baseUrl = 'https://api.anthropic.com/v1';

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

  private async fetchModels(): Promise<AnthropicModelsResponse | null> {
    const key = apiKey();
    if (!key) {
      return null;
    }
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);
      try {
        const response = await fetch(`${this.baseUrl}/models`, {
          headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
          signal: controller.signal,
        });
        if (!response.ok) {
          return null;
        }
        return (await response.json()) as AnthropicModelsResponse;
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
      displayName: first.display_name ?? first.id,
      provider: this.displayName,
    };
  }

  async getContextUsage(): Promise<ContextUsage | null> {
    const model = await this.getActiveModel();
    if (!model) {
      return null;
    }
    const maxTokens = 200_000;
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
