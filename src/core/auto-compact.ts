import type { ContextUsage } from '../types/context';
import { Settings } from './settings';
import { EventBus } from './event-bus';
import { ProviderManager } from './provider-manager';
import type { HistoryStore } from './history-store';
import { TokenCounter } from '../services/token-counter';
import { now } from '../utils/time';

export class AutoCompactEngine {
  private readonly settings: Settings;
  private readonly bus: EventBus;
  private readonly providers: ProviderManager;
  private readonly history: HistoryStore;
  private readonly tokenCounter: TokenCounter;
  private running = false;

  constructor(options: {
    settings: Settings;
    bus: EventBus;
    providers: ProviderManager;
    history: HistoryStore;
    tokenCounter: TokenCounter;
  }) {
    this.settings = options.settings;
    this.bus = options.bus;
    this.providers = options.providers;
    this.history = options.history;
    this.tokenCounter = options.tokenCounter;
  }

  shouldCompact(usage: ContextUsage): boolean {
    const config = this.settings.autoCompact;
    if (!config.enabled || this.running) {
      return false;
    }
    const overThreshold = usage.percentage >= config.threshold;
    const overMax = config.maxTokens > 0 && usage.usedTokens >= config.maxTokens;
    return overThreshold || overMax;
  }

  async run(usage: ContextUsage, providerId: string): Promise<void> {
    if (this.running) {
      return;
    }
    this.running = true;
    try {
      const provider =
        this.providers.getAll().find((p) => p.id === providerId) ?? this.providers.getActive();
      if (!provider) {
        return;
      }

      if (this.settings.autoCompact.checkpoint) {
        await provider.createCheckpoint(`auto-compact ${now()}`);
      }

      let summary: string | null = null;
      if (this.settings.autoCompact.summarize) {
        summary = await provider.requestSummary();
        if (summary) {
          const count = this.tokenCounter.estimate(summary);
          this.history.recordSummary({
            timestamp: now(),
            providerId,
            tokenCount: count,
            preview: summary.slice(0, 120),
          });
          this.bus.publish({
            type: 'summarized',
            providerId,
            tokenCount: count,
            preview: summary.slice(0, 120),
          });
        }
      }

      const compacted = await provider.requestCompact();
      if (compacted) {
        this.history.recordCompact({
          timestamp: now(),
          method: 'auto',
          previousTokens: usage.usedTokens,
          newTokens: Math.max(0, Math.round(usage.usedTokens * 0.3)),
          providerId,
        });
        this.bus.publish({
          type: 'compacted',
          providerId,
          previousTokens: usage.usedTokens,
          newTokens: Math.max(0, Math.round(usage.usedTokens * 0.3)),
        });
      }
    } catch {
      // une compaction échouée ne doit pas casser la boucle
    } finally {
      this.running = false;
    }
  }
}
