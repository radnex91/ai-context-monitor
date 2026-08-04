import * as vscode from 'vscode';
import type { RagMetrics } from '../types/metrics';
import { Settings } from '../core/settings';
import { EventBus } from '../core/event-bus';
import { movingAverage } from '../utils/math';

export class RagManager implements vscode.Disposable {
  private readonly settings: Settings;
  private readonly bus: EventBus;

  private connected = false;
  private documentsIndexed = 0;
  private queries = 0;
  private averageSearchTimeMs = 0;
  private documentsRetrieved = 0;

  constructor(settings: Settings, bus: EventBus) {
    this.settings = settings;
    this.bus = bus;
  }

  async checkConnection(): Promise<boolean> {
    const config = this.settings.rag;
    if (!config.enabled || !config.endpoint) {
      this.connected = false;
      return false;
    }
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 2000);
      try {
        const response = await fetch(`${config.endpoint}/health`, {
          signal: controller.signal,
          headers: config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : undefined,
        });
        this.connected = response.ok;
      } finally {
        clearTimeout(timeout);
      }
    } catch {
      this.connected = false;
    }
    this.publish();
    return this.connected;
  }

  async search(query: string, topK = 5): Promise<Array<{ docId: string; score: number }>> {
    if (!this.connected) {
      return [];
    }
    const config = this.settings.rag;
    const started = Date.now();
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      try {
        const response = await fetch(`${config.endpoint}/search`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {}),
          },
          body: JSON.stringify({ query, top_k: topK }),
          signal: controller.signal,
        });
        if (!response.ok) {
          return [];
        }
        const body = (await response.json()) as {
          results?: Array<{ docId: string; score: number }>;
          total?: number;
        };
        this.queries += 1;
        this.averageSearchTimeMs = movingAverage(
          this.averageSearchTimeMs,
          Date.now() - started,
          30
        );
        this.documentsRetrieved += body.results?.length ?? 0;
        this.publish();
        return body.results ?? [];
      } finally {
        clearTimeout(timeout);
      }
    } catch {
      return [];
    }
  }

  setDocumentsIndexed(count: number): void {
    this.documentsIndexed = count;
    this.publish();
  }

  private publish(): void {
    this.bus.publish({ type: 'rag-update', metrics: this.getMetrics() });
  }

  getMetrics(): RagMetrics {
    return {
      connected: this.connected,
      documentsIndexed: this.documentsIndexed,
      queries: this.queries,
      averageSearchTimeMs:
        this.averageSearchTimeMs > 0 ? Math.round(this.averageSearchTimeMs) : undefined,
      documentsRetrieved: this.documentsRetrieved,
    };
  }

  dispose(): void {
    this.connected = false;
  }
}
