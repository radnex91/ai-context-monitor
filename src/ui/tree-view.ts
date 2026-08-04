import * as vscode from 'vscode';
import type { MonitorSnapshot } from '../core/monitor';
import type { HistoryStore } from '../core/history-store';
import { formatBytes, formatDuration, formatTokens } from '../utils/format';

class MonitorNode extends vscode.TreeItem {
  constructor(label: string, tooltip: string, icon: string, children: MonitorNode[] = []) {
    super(
      label,
      children.length > 0
        ? vscode.TreeItemCollapsibleState.Collapsed
        : vscode.TreeItemCollapsibleState.None
    );
    this.tooltip = tooltip;
    this.iconPath = new vscode.ThemeIcon(icon);
    this.children = children;
  }
  children: MonitorNode[] = [];
}

export class MonitorTreeProvider implements vscode.TreeDataProvider<MonitorNode> {
  private readonly history: HistoryStore;
  private snapshot: MonitorSnapshot | undefined;
  private readonly onDidChangeEmitter = new vscode.EventEmitter<void>();

  readonly onDidChangeTreeData: vscode.Event<void> = this.onDidChangeEmitter.event;

  constructor(history: HistoryStore) {
    this.history = history;
  }

  update(snapshot: MonitorSnapshot): void {
    this.snapshot = snapshot;
    this.onDidChangeEmitter.fire();
  }

  getTreeItem(element: MonitorNode): vscode.TreeItem {
    return element;
  }

  getChildren(element?: MonitorNode): vscode.ProviderResult<MonitorNode[]> {
    if (!element) {
      return this.buildRoot();
    }
    return element.children;
  }

  private buildRoot(): MonitorNode[] {
    const snapshot = this.snapshot;
    const usage = snapshot?.context;
    if (!usage) {
      return [new MonitorNode('En attente des métriques…', 'Démarrage du surveillant', 'pulse')];
    }

    const color = usage.percentage >= 85 ? 'red' : usage.percentage >= 60 ? 'yellow' : 'green';

    const nodes: MonitorNode[] = [];

    const contextNode = new MonitorNode(
      `Contexte ${usage.percentage.toFixed(0)}%`,
      `${usage.usedTokens.toLocaleString()} / ${usage.maxTokens.toLocaleString()} tokens — ${usage.remainingTokens.toLocaleString()} restants`,
      'symbol-namespace'
    );
    contextNode.children = [
      new MonitorNode(
        `Utilisés : ${formatTokens(usage.usedTokens)}`,
        'Tokens utilisés',
        'arrow-up'
      ),
      new MonitorNode(`Maximum : ${formatTokens(usage.maxTokens)}`, 'Tokens maximum', 'dashboard'),
      new MonitorNode(
        `Restants : ${formatTokens(usage.remainingTokens)}`,
        'Tokens restants',
        'arrow-down'
      ),
    ];
    nodes.push(contextNode);

    if (snapshot.model) {
      const modelNode = new MonitorNode(
        `Modèle : ${snapshot.model.displayName}`,
        snapshot.model.id,
        'vm'
      );
      modelNode.children = [
        new MonitorNode(`Provider : ${snapshot.model.provider}`, 'Fournisseur', 'cloud'),
        ...(snapshot.model.contextLength
          ? [
              new MonitorNode(
                `Contexte : ${formatTokens(snapshot.model.contextLength)}`,
                'Taille du contexte',
                'layers'
              ),
            ]
          : []),
        ...(snapshot.model.keepAlive
          ? [new MonitorNode(`Keep-alive : ${snapshot.model.keepAlive}`, 'Keep-alive', 'watch')]
          : []),
      ];
      nodes.push(modelNode);
    }

    const memory = snapshot.memory;
    const memoryNode = new MonitorNode(
      `RAM ${memory.ramPercent.toFixed(0)}%`,
      `${formatBytes(memory.ramUsedMB)} / ${formatBytes(memory.ramTotalMB)}`,
      'device-desktop'
    );
    memoryNode.children = [
      new MonitorNode(
        `RAM : ${formatBytes(memory.ramUsedMB)} / ${formatBytes(memory.ramTotalMB)}`,
        'Mémoire RAM',
        'chip'
      ),
      ...(memory.vramUsedMB !== undefined
        ? [
            new MonitorNode(
              `VRAM : ${formatBytes(memory.vramUsedMB)}${memory.vramTotalMB ? ` / ${formatBytes(memory.vramTotalMB)}` : ''}`,
              'Mémoire vidéo',
              'pulse'
            ),
          ]
        : []),
      ...(memory.gpuName
        ? [new MonitorNode(`GPU : ${memory.gpuName}`, 'Carte graphique', 'graph-line')]
        : []),
    ];
    nodes.push(memoryNode);

    const response = snapshot.response;
    nodes.push(
      new MonitorNode(
        `Requêtes : ${response.totalRequests} (${formatDuration(response.averageResponseTimeMs)})`,
        'Temps de réponse moyen',
        'timer'
      )
    );

    const files = snapshot.files;
    nodes.push(
      new MonitorNode(
        `Fichiers : ${files.filesSent} analysés · ${files.filesModified} modifiés`,
        'Fichiers envoyés / modifiés',
        'files'
      )
    );

    const mcp = snapshot.mcp;
    const mcpNode = new MonitorNode(
      `MCP ${mcp.connected ? `● ${mcp.totalCalls} appels` : '○ non détecté'}`,
      mcp.serverName ?? 'Serveur MCP',
      'plug'
    );
    mcpNode.children = mcp.recentCalls
      .slice(0, 5)
      .map(
        (call) =>
          new MonitorNode(
            `${call.tool} ${call.success ? '✓' : '✗'} ${formatDuration(call.durationMs)}`,
            call.server,
            call.success ? 'pass' : 'error'
          )
      );
    nodes.push(mcpNode);

    const rag = snapshot.rag;
    nodes.push(
      new MonitorNode(
        `RAG ${rag.connected ? `● ${rag.documentsIndexed} docs` : '○ inactif'}`,
        'Recherche augmentée',
        'database'
      )
    );

    const alerts = this.history.getAlerts();
    const lastAlert = alerts[alerts.length - 1];
    nodes.push(
      new MonitorNode(
        lastAlert
          ? `Dernière alerte : ${lastAlert.level} (${lastAlert.percentage.toFixed(0)}%)`
          : 'Aucune alerte',
        lastAlert ? new Date(lastAlert.timestamp).toLocaleString('fr-FR') : '',
        color === 'red' ? 'error' : color === 'yellow' ? 'warning' : 'check'
      )
    );

    return nodes;
  }

  dispose(): void {
    this.onDidChangeEmitter.dispose();
  }
}
