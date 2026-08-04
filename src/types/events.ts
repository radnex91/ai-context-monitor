import type { ContextUsage, ModelInfo } from './context';
import type { McpCallRecord, RagMetrics } from './metrics';

export type AlertLevel = 'info' | 'warning' | 'critical' | 'blocked';

export type MonitorEvent =
  | { type: 'context-update'; usage: ContextUsage; model: ModelInfo | null }
  | { type: 'model-change'; model: ModelInfo }
  | { type: 'alert'; level: AlertLevel; usage: ContextUsage }
  | { type: 'compacted'; providerId: string; previousTokens: number; newTokens: number }
  | { type: 'summarized'; providerId: string; tokenCount: number; preview: string }
  | { type: 'checkpoint'; providerId: string; usedTokens: number; label: string }
  | { type: 'mcp-call'; record: McpCallRecord }
  | { type: 'rag-update'; metrics: RagMetrics }
  | { type: 'blocked' }
  | { type: 'unblocked' }
  | { type: 'error'; message: string };
