export interface MemoryMetrics {
  ramUsedMB: number;
  ramTotalMB: number;
  ramPercent: number;
  vramUsedMB?: number;
  vramTotalMB?: number;
  vramPercent?: number;
  gpuName?: string;
  cpuPercent?: number;
}

export interface ResponseMetrics {
  totalRequests: number;
  averageResponseTimeMs: number;
  lastResponseTimeMs?: number;
  totalInputTokens: number;
  totalOutputTokens: number;
}

export interface FileMetrics {
  filesSent: number;
  filesModified: number;
}

export interface McpCallRecord {
  timestamp: number;
  tool: string;
  server: string;
  durationMs: number;
  success: boolean;
}

export interface McpMetrics {
  connected: boolean;
  serverName?: string;
  totalCalls: number;
  recentCalls: McpCallRecord[];
}

export interface RagMetrics {
  connected: boolean;
  documentsIndexed: number;
  queries: number;
  averageSearchTimeMs?: number;
  documentsRetrieved: number;
}

export interface CompactRecord {
  timestamp: number;
  method: 'auto' | 'manual';
  previousTokens: number;
  newTokens: number;
  providerId: string;
}

export interface SummaryRecord {
  timestamp: number;
  providerId: string;
  tokenCount: number;
  preview: string;
}

export interface CheckpointRecord {
  id: string;
  timestamp: number;
  providerId: string;
  usedTokens: number;
  label: string;
}

export interface HistorySnapshot {
  timestamp: number;
  usedTokens: number;
  percentage: number;
  ramPercent: number;
  responseTimeMs: number;
}

export interface AlertRecord {
  timestamp: number;
  level: 'info' | 'warning' | 'critical' | 'blocked';
  percentage: number;
}
