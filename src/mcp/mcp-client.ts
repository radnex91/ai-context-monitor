import { spawn, type ChildProcessWithoutNullStreams } from 'child_process';
import * as vscode from 'vscode';
import type { McpCallRecord, McpMetrics } from '../types/metrics';
import { EventBus } from '../core/event-bus';
import type { HistoryStore } from '../core/history-store';
import { Settings } from '../core/settings';

interface JsonRpcRequest {
  jsonrpc: '2.0';
  id: number;
  method: string;
  params?: unknown;
}

interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: number;
  result?: unknown;
  error?: { code: number; message: string };
}

interface McpTool {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
}

const MAX_RECENT_CALLS = 50;

export class McpClient implements vscode.Disposable {
  private readonly bus: EventBus;
  private readonly history: HistoryStore;
  private readonly settings: Settings;

  private child: ChildProcessWithoutNullStreams | undefined;
  private buffer = '';
  private nextId = 1;
  private pending = new Map<number, (response: JsonRpcResponse) => void>();
  private tools: McpTool[] = [];
  private connected = false;
  private serverName = '';
  private totalCalls = 0;
  private recentCalls: McpCallRecord[] = [];

  constructor(settings: Settings, bus: EventBus, history: HistoryStore) {
    this.settings = settings;
    this.bus = bus;
    this.history = history;
  }

  async connect(): Promise<boolean> {
    if (!this.settings.mcp.enabled) {
      return false;
    }
    const command = this.settings.mcp.serverCommand || this.defaultServerCommand();
    if (!command) {
      return false;
    }
    const [cmd, ...args] = command.split(/\s+/);
    if (!cmd) {
      return false;
    }
    try {
      this.child = spawn(cmd, args, { stdio: ['pipe', 'pipe', 'pipe'] });
      this.child.stdout.on('data', (chunk: Buffer) => this.onData(chunk.toString()));
      this.child.stderr.on('data', () => {
        // logs stderr ignorés (bruit inutile)
      });
      this.child.on('exit', () => {
        this.connected = false;
      });

      const started = await this.request('initialize', {
        protocolVersion: '2024-11-05',
        capabilities: {},
        clientInfo: { name: 'ai-context-monitor', version: '0.1.0' },
      }).catch(() => undefined);

      if (!started) {
        this.child.kill();
        return false;
      }

      await this.request('notifications/initialized', {}).catch(() => undefined);
      const toolsResult = (await this.request('tools/list').catch(() => undefined)) as
        { tools?: McpTool[] } | undefined;
      this.tools = toolsResult?.tools ?? [];
      this.connected = true;
      return true;
    } catch {
      return false;
    }
  }

  private defaultServerCommand(): string {
    return 'npx -y @ai-context-monitor/mcp-server';
  }

  private onData(data: string): void {
    this.buffer += data;
    let idx: number;
    while ((idx = this.buffer.indexOf('\n')) >= 0) {
      const line = this.buffer.slice(0, idx).trim();
      this.buffer = this.buffer.slice(idx + 1);
      if (line) {
        this.handleLine(line);
      }
    }
  }

  private handleLine(line: string): void {
    try {
      const message = JSON.parse(line) as JsonRpcResponse;
      const resolve = this.pending.get(message.id);
      if (resolve) {
        this.pending.delete(message.id);
        resolve(message);
      }
    } catch {
      // ligne invalide
    }
  }

  private request(method: string, params?: unknown): Promise<unknown> {
    if (!this.child) {
      return Promise.reject(new Error('MCP non connecté'));
    }
    const child = this.child;
    const id = this.nextId++;
    const payload: JsonRpcRequest = { jsonrpc: '2.0', id, method, params };
    return new Promise((resolve, reject) => {
      this.pending.set(id, (response) => {
        if (response.error) {
          reject(new Error(response.error.message));
        } else {
          resolve(response.result);
        }
      });
      child.stdin.write(`${JSON.stringify(payload)}\n`);
    });
  }

  getTools(): McpTool[] {
    return this.tools;
  }

  async callTool(tool: string, args: Record<string, unknown>): Promise<unknown> {
    if (!this.connected) {
      throw new Error('MCP non connecté');
    }
    const started = Date.now();
    let success = false;
    try {
      const result = await this.request('tools/call', { name: tool, arguments: args });
      success = true;
      return result;
    } finally {
      const record: McpCallRecord = {
        timestamp: Date.now(),
        tool,
        server: this.serverName || 'unknown',
        durationMs: Date.now() - started,
        success,
      };
      this.totalCalls += 1;
      this.recentCalls = [record, ...this.recentCalls].slice(0, MAX_RECENT_CALLS);
      this.history.recordMcpCall(record);
      this.bus.publish({ type: 'mcp-call', record });
    }
  }

  async contextStatus(): Promise<unknown> {
    return this.callTool('context_status', {});
  }

  async contextSummary(): Promise<unknown> {
    return this.callTool('context_summary', {});
  }

  async contextCompact(): Promise<unknown> {
    return this.callTool('context_compact', {});
  }

  async contextCheckpoint(label?: string): Promise<unknown> {
    return this.callTool('context_checkpoint', { label });
  }

  async contextRestore(id?: string): Promise<unknown> {
    return this.callTool('context_restore', { id });
  }

  async contextHistory(): Promise<unknown> {
    return this.callTool('context_history', {});
  }

  async tokenUsage(): Promise<unknown> {
    return this.callTool('token_usage', {});
  }

  async workflowStatus(): Promise<unknown> {
    return this.callTool('workflow_status', {});
  }

  getMetrics(): McpMetrics {
    return {
      connected: this.connected,
      serverName: this.serverName || undefined,
      totalCalls: this.totalCalls,
      recentCalls: this.recentCalls,
    };
  }

  dispose(): void {
    if (this.child) {
      this.child.kill();
      this.child = undefined;
    }
    this.pending.clear();
  }
}
