export interface AlertsConfig {
  infoThreshold: number;
  warningThreshold: number;
  criticalThreshold: number;
  notifications: boolean;
  autoBlockAt100: boolean;
}

export interface AutoCompactConfig {
  enabled: boolean;
  threshold: number;
  summarize: boolean;
  checkpoint: boolean;
  maxTokens: number;
}

export interface StatusBarConfig {
  show: boolean;
  showTokens: boolean;
}

export interface ProvidersConfig {
  cline: { enabled: boolean };
  claude: { enabled: boolean };
  continue: { enabled: boolean };
  roo: { enabled: boolean };
  ollama: { enabled: boolean };
  openai: { enabled: boolean };
  anthropic: { enabled: boolean };
  openrouter: { enabled: boolean };
  opencode: { enabled: boolean };
}

export interface OllamaConfig {
  baseUrl: string;
  keepAlive: string;
}

export interface McpConfig {
  enabled: boolean;
  serverCommand: string;
}

export interface RagConfig {
  enabled: boolean;
  endpoint: string;
  apiKey: string;
}

export interface AiContextMonitorConfig {
  polling: { intervalMs: number };
  statusBar: StatusBarConfig;
  alerts: AlertsConfig;
  autoCompact: AutoCompactConfig;
  providers: ProvidersConfig;
  ollama: OllamaConfig;
  tokenEstimation: { charsPerToken: number };
  mcp: McpConfig;
  rag: RagConfig;
}
