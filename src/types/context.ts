export type ModelState = 'idle' | 'working' | 'compacting' | 'error' | 'blocked';

export interface ModelInfo {
  id: string;
  displayName: string;
  provider: string;
  maxContextTokens?: number;
  contextLength?: number;
  keepAlive?: string;
  loadDurationMs?: number;
}

export interface ModelStatus {
  state: ModelState;
  message?: string;
}

export interface ContextUsage {
  usedTokens: number;
  maxTokens: number;
  percentage: number;
  remainingTokens: number;
}
