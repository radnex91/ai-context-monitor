import type { Disposable } from 'vscode';
import type { ContextUsage, ModelInfo, ModelStatus } from './context';
import type {
  FileMetrics,
  McpMetrics,
  MemoryMetrics,
  RagMetrics,
  ResponseMetrics,
} from './metrics';

export interface ProviderSnapshot {
  providerId: string;
  context?: ContextUsage;
  model?: ModelInfo;
  status?: ModelStatus;
  memory?: MemoryMetrics;
  response?: ResponseMetrics;
  files?: FileMetrics;
  mcp?: McpMetrics;
  rag?: RagMetrics;
}

export interface ProviderCapabilities {
  canCompact: boolean;
  canSummarize: boolean;
  canCheckpoint: boolean;
  canBlockSend: boolean;
  nativeContext: boolean;
}

export interface IContextProvider extends Disposable {
  readonly id: string;
  readonly displayName: string;
  readonly capabilities: ProviderCapabilities;
  readonly isActive: boolean;

  activate(): Promise<void>;
  deactivate(): Promise<void>;

  getSnapshot(): Promise<ProviderSnapshot>;
  getActiveModel(): Promise<ModelInfo | null>;
  getContextUsage(): Promise<ContextUsage | null>;

  requestCompact(): Promise<boolean>;
  requestSummary(): Promise<string | null>;
  createCheckpoint(label?: string): Promise<boolean>;
  restoreCheckpoint(id?: string): Promise<boolean>;
  blockSend(reason: string): Promise<void>;
  unblockSend(): Promise<void>;
}
