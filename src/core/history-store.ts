import * as vscode from 'vscode';
import type {
  AlertRecord,
  CheckpointRecord,
  CompactRecord,
  HistorySnapshot,
  McpCallRecord,
  SummaryRecord,
} from '../types/metrics';
import type { MonitorSnapshot } from './monitor';

const MAX_SNAPSHOTS = 200;
const MAX_ALERTS = 100;
const MAX_COMPACTS = 50;
const MAX_SUMMARIES = 50;
const MAX_CHECKPOINTS = 50;
const MAX_MCP_CALLS = 100;

interface PersistedState {
  snapshots: HistorySnapshot[];
  alerts: AlertRecord[];
  compacts: CompactRecord[];
  summaries: SummaryRecord[];
  checkpoints: CheckpointRecord[];
  mcpCalls: McpCallRecord[];
}

export class HistoryStore implements vscode.Disposable {
  private readonly state: PersistedState;
  private readonly memento: vscode.Memento;
  private recordCounter = 0;

  constructor(memento: vscode.Memento) {
    this.memento = memento;
    this.state = memento.get<PersistedState>('history', {
      snapshots: [],
      alerts: [],
      compacts: [],
      summaries: [],
      checkpoints: [],
      mcpCalls: [],
    });
  }

  shouldRecord(): boolean {
    this.recordCounter += 1;
    return this.recordCounter % 5 === 0;
  }

  recordSnapshot(snapshot: MonitorSnapshot): void {
    this.state.snapshots.push({
      timestamp: snapshot.timestamp,
      usedTokens: snapshot.context.usedTokens,
      percentage: snapshot.context.percentage,
      ramPercent: snapshot.memory.ramPercent,
      responseTimeMs: snapshot.response.averageResponseTimeMs,
    });
    if (this.state.snapshots.length > MAX_SNAPSHOTS) {
      this.state.snapshots.shift();
    }
    this.persist();
  }

  recordAlert(record: AlertRecord): void {
    this.state.alerts.push(record);
    if (this.state.alerts.length > MAX_ALERTS) {
      this.state.alerts.shift();
    }
    this.persist();
  }

  recordCompact(record: CompactRecord): void {
    this.state.compacts.push(record);
    if (this.state.compacts.length > MAX_COMPACTS) {
      this.state.compacts.shift();
    }
    this.persist();
  }

  recordSummary(record: SummaryRecord): void {
    this.state.summaries.push(record);
    if (this.state.summaries.length > MAX_SUMMARIES) {
      this.state.summaries.shift();
    }
    this.persist();
  }

  recordCheckpoint(record: CheckpointRecord): void {
    this.state.checkpoints.push(record);
    if (this.state.checkpoints.length > MAX_CHECKPOINTS) {
      this.state.checkpoints.shift();
    }
    this.persist();
  }

  recordMcpCall(record: McpCallRecord): void {
    this.state.mcpCalls.push(record);
    if (this.state.mcpCalls.length > MAX_MCP_CALLS) {
      this.state.mcpCalls.shift();
    }
    this.persist();
  }

  getSnapshots(): HistorySnapshot[] {
    return [...this.state.snapshots];
  }

  getAlerts(): AlertRecord[] {
    return [...this.state.alerts];
  }

  getCompacts(): CompactRecord[] {
    return [...this.state.compacts];
  }

  getSummaries(): SummaryRecord[] {
    return [...this.state.summaries];
  }

  getCheckpoints(): CheckpointRecord[] {
    return [...this.state.checkpoints];
  }

  getMcpCalls(): McpCallRecord[] {
    return [...this.state.mcpCalls];
  }

  clear(): void {
    this.state.snapshots = [];
    this.state.alerts = [];
    this.state.compacts = [];
    this.state.summaries = [];
    this.state.checkpoints = [];
    this.state.mcpCalls = [];
    this.persist();
  }

  private persist(): void {
    void this.memento.update('history', this.state);
  }

  dispose(): void {
    this.persist();
  }
}
