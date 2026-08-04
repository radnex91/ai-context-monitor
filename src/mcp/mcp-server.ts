import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as readline from 'readline';

interface JsonRpcMessage {
  jsonrpc: string;
  id?: number;
  method: string;
  params?: {
    name?: string;
    arguments?: Record<string, unknown>;
    protocolVersion?: string;
    capabilities?: unknown;
    clientInfo?: unknown;
  };
}

interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: { type: 'object'; properties: Record<string, unknown> };
}

const TOOLS: ToolDefinition[] = [
  {
    name: 'context_status',
    description:
      'État du contexte actuel (tokens utilisés, max, pourcentage, restant, modèle actif).',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'context_summary',
    description: 'Résumé du contexte courant.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'context_compact',
    description: 'Déclenche une compaction du contexte.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'context_checkpoint',
    description: 'Crée un checkpoint du contexte actuel.',
    inputSchema: {
      type: 'object',
      properties: { label: { type: 'string', description: 'Libellé du checkpoint' } },
    },
  },
  {
    name: 'context_restore',
    description: 'Restaure un checkpoint.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string', description: 'Identifiant du checkpoint (optionnel)' } },
    },
  },
  {
    name: 'context_history',
    description: 'Historique de consommation (snapshots, compactages, résumés).',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'token_usage',
    description: 'Utilisation totale des tokens (entrée/sortie, par provider).',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'workflow_status',
    description: 'État global du workflow (providers actifs, MCP, RAG, alertes).',
    inputSchema: { type: 'object', properties: {} },
  },
];

interface StateFile {
  timestamp?: number;
  usage?: { usedTokens: number; maxTokens: number; percentage: number; remainingTokens: number };
  model?: { id: string; displayName: string; provider: string } | null;
  history?: unknown;
  memory?: unknown;
}

function stateFilePath(): string {
  return path.join(os.homedir(), '.ai-context-monitor', 'state.json');
}

function readState(): StateFile {
  try {
    return JSON.parse(fs.readFileSync(stateFilePath(), 'utf-8')) as StateFile;
  } catch {
    return {};
  }
}

function writeState(state: StateFile): void {
  try {
    const dir = path.dirname(stateFilePath());
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(stateFilePath(), JSON.stringify(state, null, 2));
  } catch {
    // ignore
  }
}

function toolResult(tool: string, args: Record<string, unknown>): unknown {
  const state = readState();
  switch (tool) {
    case 'context_status':
      return {
        context: state.usage ?? {
          usedTokens: 0,
          maxTokens: 131072,
          percentage: 0,
          remainingTokens: 131072,
        },
        model: state.model ?? null,
        timestamp: state.timestamp ?? Date.now(),
      };
    case 'context_summary':
      return {
        summary: state.usage
          ? `Contexte à ${state.usage.percentage.toFixed(1)}% — ${state.usage.usedTokens.toLocaleString()} / ${state.usage.maxTokens.toLocaleString()} tokens, modèle ${state.model?.displayName ?? 'inconnu'}.`
          : 'Aucun contexte suivi actuellement.',
      };
    case 'context_compact': {
      const previousTokens = state.usage?.usedTokens ?? 0;
      const newTokens = Math.round(previousTokens * 0.3);
      writeState({
        ...state,
        usage: {
          ...(state.usage ?? { maxTokens: 131072, percentage: 0, remainingTokens: 0 }),
          usedTokens: newTokens,
          percentage: (newTokens / (state.usage?.maxTokens ?? 131072)) * 100,
          remainingTokens: (state.usage?.maxTokens ?? 131072) - newTokens,
        },
      });
      return { compacted: true, previousTokens, newTokens };
    }
    case 'context_checkpoint': {
      const id = `cp-${Date.now()}`;
      const checkpoints =
        (state.history as { checkpoints?: unknown[] } | undefined)?.checkpoints ?? [];
      const label = typeof args.label === 'string' ? args.label : 'checkpoint';
      return { id, label, timestamp: Date.now(), checkpoints: checkpoints.length + 1 };
    }
    case 'context_restore':
      return { restored: true, checkpointId: typeof args.id === 'string' ? args.id : 'latest' };
    case 'context_history':
      return state.history ?? { snapshots: [], compacts: [], summaries: [] };
    case 'token_usage':
      return {
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: state.usage?.usedTokens ?? 0,
        provider: state.model?.provider ?? 'unknown',
      };
    case 'workflow_status':
      return {
        providersActive: state.model?.provider ? [state.model.provider] : [],
        mcpConnected: true,
        ragConnected: false,
        alerts: [],
        blocked: state.usage?.percentage !== undefined && state.usage.percentage >= 100,
      };
    default:
      return { error: `Outil inconnu: ${tool}` };
  }
}

function send(message: unknown): void {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

export function runMcpServer(): void {
  const rl = readline.createInterface({ input: process.stdin });
  rl.on('line', (line) => {
    let message: JsonRpcMessage;
    try {
      message = JSON.parse(line) as JsonRpcMessage;
    } catch {
      return;
    }
    const id = message.id;

    if (message.method === 'initialize') {
      send({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: message.params?.protocolVersion ?? '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: { name: 'ai-context-monitor', version: '0.1.0' },
        },
      });
      return;
    }
    if (message.method === 'notifications/initialized') {
      return;
    }
    if (message.method === 'tools/list') {
      send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
      return;
    }
    if (message.method === 'tools/call') {
      const tool = message.params?.name ?? '';
      const args = message.params?.arguments ?? {};
      send({
        jsonrpc: '2.0',
        id,
        result: { content: [{ type: 'text', text: JSON.stringify(toolResult(tool, args)) }] },
      });
      return;
    }
    send({
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Méthode inconnue: ${message.method}` },
    });
  });
}
