import { BaseProvider } from '../base-provider';
import type { ProviderCapabilities, ProviderSnapshot } from '../../types/provider';
import type { ContextUsage, ModelInfo } from '../../types/context';

interface OpenAIModelsResponse {
  data?: Array<{ id: string }>;
}

function apiKey(): string | undefined {
  return process.env.OPENAI_API_KEY;
}

export class OpenAiProvider extends BaseProvider {
  readonly id = 'openai';
  readonly displayName = 'OpenAI';

  private baseUrl = 'https://api.openai.com/v1';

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

  private async fetchModels(): Promise<OpenAIModelsResponse | null> {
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
        return (await response.json()) as OpenAIModelsResponse;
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
      displayName: first.id,
      provider: this.displayName,
    };
  }

  async getContextUsage(): Promise<ContextUsage | null> {
    const model = await this.getActiveModel();
    if (!model) {
      return null;
    }
    const maxTokens = 128_000;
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
