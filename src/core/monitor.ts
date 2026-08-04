import * as vscode from 'vscode';
import type { ProviderSnapshot } from '../types/provider';
import type { ContextUsage, ModelInfo, ModelStatus } from '../types/context';
import type {
  FileMetrics,
  McpMetrics,
  MemoryMetrics,
  RagMetrics,
  ResponseMetrics,
} from '../types/metrics';
import { Settings } from './settings';
import { ProviderManager } from './provider-manager';
import { EventBus } from './event-bus';
import { TokenCounter } from '../services/token-counter';
import { getMemoryMetrics } from '../services/system-info';
import { RequestTracker } from '../services/request-tracker';
import { FileWatcher } from '../services/file-watcher';
import { StatusBarController } from './status-bar';
import { AlertManager } from './alert-manager';
import { AutoCompactEngine } from './auto-compact';
import { HistoryStore } from './history-store';
import type { McpClient } from '../mcp/mcp-client';
import type { RagManager } from '../rag/rag-manager';

export interface MonitorSnapshot {
  timestamp: number;
  context: ContextUsage;
  model: ModelInfo | null;
  status: ModelStatus;
  memory: MemoryMetrics;
  response: ResponseMetrics;
  files: FileMetrics;
  mcp: McpMetrics;
  rag: RagMetrics;
}

export class MonitorEngine implements vscode.Disposable {
  private readonly settings: Settings;
  private readonly bus: EventBus;
  private readonly providers: ProviderManager;
  private readonly tokenCounter: TokenCounter;
  private readonly requestTracker: RequestTracker;
  private readonly fileWatcher: FileWatcher;
  private readonly statusBar: StatusBarController;
  private readonly alerts: AlertManager;
  private readonly autoCompact: AutoCompactEngine;
  private readonly history: HistoryStore;
  private readonly mcp?: McpClient;
  private readonly rag?: RagManager;
  private readonly onCollect?: (snapshot: MonitorSnapshot) => void;

  private timer: NodeJS.Timeout | undefined;
  private lastUsage: ContextUsage | undefined;
  private lastModel: ModelInfo | null = null;

  constructor(options: {
    settings: Settings;
    bus: EventBus;
    providers: ProviderManager;
    tokenCounter: TokenCounter;
    requestTracker: RequestTracker;
    fileWatcher: FileWatcher;
    statusBar: StatusBarController;
    alerts: AlertManager;
    autoCompact: AutoCompactEngine;
    history: HistoryStore;
    mcp?: McpClient;
    rag?: RagManager;
    onCollect?: (snapshot: MonitorSnapshot) => void;
  }) {
    this.settings = options.settings;
    this.bus = options.bus;
    this.providers = options.providers;
    this.tokenCounter = options.tokenCounter;
    this.requestTracker = options.requestTracker;
    this.fileWatcher = options.fileWatcher;
    this.statusBar = options.statusBar;
    this.alerts = options.alerts;
    this.autoCompact = options.autoCompact;
    this.history = options.history;
    this.mcp = options.mcp;
    this.rag = options.rag;
    this.onCollect = options.onCollect;
  }

  start(): void {
    this.stop();
    this.timer = setInterval(() => void this.collect(), this.settings.pollingIntervalMs);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  async collect(): Promise<MonitorSnapshot> {
    const active = this.providers.getActive();
    const snapshot = active ? await active.getSnapshot().catch(() => undefined) : undefined;

    const usage = this.resolveContext(active, snapshot);
    const model =
      snapshot?.model ?? (await active?.getActiveModel().catch(() => null)) ?? this.lastModel;
    const memory = snapshot?.memory ??
      (await getMemoryMetrics().catch(() => undefined)) ?? {
        ramUsedMB: 0,
        ramTotalMB: 0,
        ramPercent: 0,
      };

    if (model) {
      this.lastModel = model;
    }

    const result: MonitorSnapshot = {
      timestamp: Date.now(),
      context: usage,
      model,
      status: snapshot?.status ?? { state: 'idle' },
      memory,
      response: snapshot?.response ?? this.requestTracker.getMetrics(),
      files: snapshot?.files ?? this.fileWatcher.getMetrics(),
      mcp: this.mcp?.getMetrics() ?? { connected: false, totalCalls: 0, recentCalls: [] },
      rag: this.rag?.getMetrics() ?? {
        connected: false,
        documentsIndexed: 0,
        queries: 0,
        documentsRetrieved: 0,
      },
    };

    this.onSnapshot(result);
    this.onCollect?.(result);
    return result;
  }

  private resolveContext(
    active: { id: string } | undefined,
    snapshot: ProviderSnapshot | undefined
  ): ContextUsage {
    if (snapshot?.context) {
      return snapshot.context;
    }
    const fallbackMax = active?.id === 'ollama' ? 8192 : 131_072;
    return {
      usedTokens: 0,
      maxTokens: fallbackMax,
      percentage: 0,
      remainingTokens: fallbackMax,
    };
  }

  private onSnapshot(snapshot: MonitorSnapshot): void {
    const previous = this.lastUsage;
    this.lastUsage = snapshot.context;

    if (!previous || snapshot.context.percentage !== previous.percentage) {
      this.statusBar.update(snapshot.context, snapshot.model);
      this.bus.publish({
        type: 'context-update',
        usage: snapshot.context,
        model: snapshot.model,
      });
    }

    this.alerts.evaluate(snapshot.context);

    if (this.autoCompact.shouldCompact(snapshot.context)) {
      void this.autoCompact.run(snapshot.context, snapshot.model?.id ?? 'unknown');
    }

    if (this.history.shouldRecord()) {
      this.history.recordSnapshot(snapshot);
    }
  }

  getLastUsage(): ContextUsage | undefined {
    return this.lastUsage;
  }

  getLastModel(): ModelInfo | null {
    return this.lastModel;
  }

  getTokenCounter(): TokenCounter {
    return this.tokenCounter;
  }

  getProviders(): ProviderManager {
    return this.providers;
  }

  dispose(): void {
    this.stop();
    this.statusBar.dispose();
    this.alerts.dispose();
    this.history.dispose();
  }
}
