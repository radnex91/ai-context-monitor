import type { ResponseMetrics } from '../types/metrics';
import { movingAverage } from '../utils/math';

const WINDOW = 30;

export class RequestTracker {
  private totalRequests = 0;
  private averageResponseTimeMs = 0;
  private lastResponseTimeMs?: number;
  private totalInputTokens = 0;
  private totalOutputTokens = 0;

  record(durationMs: number, tokensIn = 0, tokensOut = 0): void {
    this.totalRequests += 1;
    this.averageResponseTimeMs = movingAverage(this.averageResponseTimeMs, durationMs, WINDOW);
    this.lastResponseTimeMs = durationMs;
    this.totalInputTokens += tokensIn;
    this.totalOutputTokens += tokensOut;
  }

  getMetrics(): ResponseMetrics {
    return {
      totalRequests: this.totalRequests,
      averageResponseTimeMs: Math.round(this.averageResponseTimeMs),
      lastResponseTimeMs: this.lastResponseTimeMs,
      totalInputTokens: this.totalInputTokens,
      totalOutputTokens: this.totalOutputTokens,
    };
  }

  reset(): void {
    this.totalRequests = 0;
    this.averageResponseTimeMs = 0;
    this.lastResponseTimeMs = undefined;
    this.totalInputTokens = 0;
    this.totalOutputTokens = 0;
  }
}
