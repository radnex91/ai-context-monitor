import * as vscode from 'vscode';
import type {
  AiContextMonitorConfig,
  AlertsConfig,
  AutoCompactConfig,
  McpConfig,
  OllamaConfig,
  RagConfig,
  StatusBarConfig,
} from '../types/config';

const SECTION = 'aiContextMonitor';

export class Settings {
  private static instance: Settings | undefined;

  static getInstance(): Settings {
    if (!Settings.instance) {
      Settings.instance = new Settings();
    }
    return Settings.instance;
  }

  private get<T>(path: string, fallback: T): T {
    return vscode.workspace.getConfiguration(SECTION).get<T>(path, fallback);
  }

  get pollingIntervalMs(): number {
    return this.get<number>('polling.intervalMs', 2000);
  }

  get statusBar(): StatusBarConfig {
    return {
      show: this.get<boolean>('statusBar.show', true),
      showTokens: this.get<boolean>('statusBar.showTokens', false),
    };
  }

  get alerts(): AlertsConfig {
    return {
      infoThreshold: this.get<number>('alerts.infoThreshold', 75),
      warningThreshold: this.get<number>('alerts.warningThreshold', 85),
      criticalThreshold: this.get<number>('alerts.criticalThreshold', 95),
      notifications: this.get<boolean>('alerts.notifications', true),
      autoBlockAt100: this.get<boolean>('alerts.autoBlockAt100', true),
    };
  }

  get autoCompact(): AutoCompactConfig {
    return {
      enabled: this.get<boolean>('autoCompact.enabled', false),
      threshold: this.get<number>('autoCompact.threshold', 85),
      summarize: this.get<boolean>('autoCompact.summarize', true),
      checkpoint: this.get<boolean>('autoCompact.checkpoint', true),
      maxTokens: this.get<number>('autoCompact.maxTokens', 0),
    };
  }

  get providers(): AiContextMonitorConfig['providers'] {
    const read = (name: string): boolean => this.get<boolean>(`providers.${name}.enabled`, true);
    return {
      cline: { enabled: read('cline') },
      claude: { enabled: read('claude') },
      continue: { enabled: read('continue') },
      roo: { enabled: read('roo') },
      ollama: { enabled: read('ollama') },
      openai: { enabled: read('openai') },
      anthropic: { enabled: read('anthropic') },
      openrouter: { enabled: read('openrouter') },
      opencode: { enabled: read('opencode') },
    };
  }

  get ollama(): OllamaConfig {
    return {
      baseUrl: this.get<string>('ollama.baseUrl', 'http://127.0.0.1:11434'),
      keepAlive: this.get<string>('ollama.keepAlive', '5m'),
    };
  }

  get tokenCharsPerToken(): number {
    return this.get<number>('tokenEstimation.charsPerToken', 4);
  }

  get mcp(): McpConfig {
    return {
      enabled: this.get<boolean>('mcp.enabled', true),
      serverCommand: this.get<string>('mcp.serverCommand', ''),
    };
  }

  get rag(): RagConfig {
    return {
      enabled: this.get<boolean>('rag.enabled', false),
      endpoint: this.get<string>('rag.endpoint', ''),
      apiKey: this.get<string>('rag.apiKey', ''),
    };
  }

  onDidChange(listener: () => void): vscode.Disposable {
    return vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration(SECTION)) {
        listener();
      }
    });
  }
}
