import * as vscode from 'vscode';
import { Settings } from './core/settings';
import { EventBus } from './core/event-bus';
import { ProviderManager } from './core/provider-manager';
import { MonitorEngine } from './core/monitor';
import { StatusBarController } from './core/status-bar';
import { AlertManager } from './core/alert-manager';
import { AutoCompactEngine } from './core/auto-compact';
import { HistoryStore } from './core/history-store';
import { TokenCounter } from './services/token-counter';
import { RequestTracker } from './services/request-tracker';
import { FileWatcher } from './services/file-watcher';
import { McpClient } from './mcp/mcp-client';
import { RagManager } from './rag/rag-manager';
import { DashboardPanel } from './ui/dashboard';
import { MonitorTreeProvider } from './ui/tree-view';
import type { MonitorSnapshot } from './core/monitor';
import { CommandRegistrar } from './commands/commands';
import { ClineProvider } from './providers/cline/cline-provider';
import { RooProvider } from './providers/roo/roo-provider';
import { ClaudeCodeProvider } from './providers/claude/claude-code-provider';
import { ContinueProvider } from './providers/continue/continue-provider';
import { OllamaProvider } from './providers/ollama/ollama-provider';
import { OpenAiProvider } from './providers/openai/openai-provider';
import { AnthropicProvider } from './providers/anthropic/anthropic-provider';
import { OpenRouterProvider } from './providers/openrouter/openrouter-provider';
import { OpenCodeProvider } from './providers/opencode/opencode-provider';

export function activate(context: vscode.ExtensionContext): void {
  const settings = Settings.getInstance();
  const bus = new EventBus();
  const history = new HistoryStore(context.globalState);
  const tokenCounter = new TokenCounter(settings.tokenCharsPerToken);
  const requestTracker = new RequestTracker();
  const fileWatcher = new FileWatcher();
  const providers = new ProviderManager();

  const mcp = new McpClient(settings, bus, history);
  const rag = new RagManager(settings, bus);

  const statusBar = new StatusBarController(settings);
  const alerts = new AlertManager(settings, bus, history);
  const autoCompact = new AutoCompactEngine({ settings, bus, providers, history, tokenCounter });

  const treeProvider = new MonitorTreeProvider(history);
  const treeView = vscode.window.createTreeView('ai-context-monitor.treeView', {
    treeDataProvider: treeProvider,
    showCollapseAll: true,
  });

  let dashboard: DashboardPanel | undefined;

  const render = (snapshot: MonitorSnapshot): void => {
    treeProvider.update(snapshot);
    if (dashboard) {
      dashboard.update(snapshot, history, settings);
    }
  };

  const engine = new MonitorEngine({
    settings,
    bus,
    providers,
    tokenCounter,
    requestTracker,
    fileWatcher,
    statusBar,
    alerts,
    autoCompact,
    history,
    mcp,
    rag,
    onCollect: render,
  });

  registerProviders(settings, providers, tokenCounter);

  const getDashboard = (): void => {
    void engine.collect().then((snapshot) => {
      dashboard = DashboardPanel.show({ snapshot, history, settings });
    });
  };

  bus.onEvent((event) => {
    if (event.type === 'error') {
      void vscode.window.showWarningMessage(`AI Context Monitor : ${event.message}`);
    }
  });

  const registrar = new CommandRegistrar(context);
  registrar.registerAll({
    engine,
    history,
    settings,
    alerts,
    statusBar,
    providers,
    mcp,
    getDashboard,
  });

  void mcp.connect();
  void rag.checkConnection();

  context.subscriptions.push(
    bus,
    history,
    fileWatcher,
    providers,
    statusBar,
    alerts,
    treeProvider,
    treeView,
    mcp,
    rag,
    {
      dispose: () => {
        engine.dispose();
        dashboard?.dispose();
      },
    }
  );

  // Le moteur notifie l'UI après chaque collecte (timer + manuel).
  engine.start();
}

function registerProviders(
  settings: Settings,
  providers: ProviderManager,
  tokenCounter: TokenCounter
): void {
  const config = settings.providers;

  // opencode est prioritaire : sessions réelles (modèle + tokens) dans sa base SQLite.
  if (config.opencode.enabled) {
    providers.register(new OpenCodeProvider());
  }
  if (config.cline.enabled) {
    providers.register(new ClineProvider(tokenCounter));
  }
  if (config.roo.enabled) {
    providers.register(new RooProvider(tokenCounter));
  }
  if (config.claude.enabled) {
    providers.register(new ClaudeCodeProvider());
  }
  if (config.continue.enabled) {
    providers.register(new ContinueProvider(tokenCounter));
  }
  if (config.ollama.enabled) {
    providers.register(new OllamaProvider(settings));
  }
  if (config.openai.enabled) {
    providers.register(new OpenAiProvider());
  }
  if (config.anthropic.enabled) {
    providers.register(new AnthropicProvider());
  }
  if (config.openrouter.enabled) {
    providers.register(new OpenRouterProvider());
  }
}

export function deactivate(): void {
  // les Disposable enregistrés dans context.subscriptions sont nettoyés par VS Code
}
