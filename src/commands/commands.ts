import * as vscode from 'vscode';
import type { MonitorEngine } from '../core/monitor';
import type { HistoryStore } from '../core/history-store';
import type { Settings } from '../core/settings';
import type { AlertManager } from '../core/alert-manager';
import type { StatusBarController } from '../core/status-bar';
import type { ProviderManager } from '../core/provider-manager';
import type { McpClient } from '../mcp/mcp-client';

export class CommandRegistrar {
  constructor(private readonly ctx: vscode.ExtensionContext) {}

  registerAll(options: {
    engine: MonitorEngine;
    history: HistoryStore;
    settings: Settings;
    alerts: AlertManager;
    statusBar: StatusBarController;
    providers: ProviderManager;
    mcp?: McpClient;
    getDashboard: () => void;
  }): void {
    const { engine, history, settings, alerts, statusBar, providers, mcp, getDashboard } = options;

    this.register('ai-context-monitor.openDashboard', () => {
      getDashboard();
    });

    this.register('ai-context-monitor.refresh', async () => {
      await engine.collect();
    });

    this.register('ai-context-monitor.compact', async () => {
      const provider = providers.getActive();
      if (!provider || !provider.capabilities.canCompact) {
        void vscode.window.showInformationMessage(
          'AI Context Monitor : aucun provider ne supporte la compaction.'
        );
        return;
      }
      const usage = engine.getLastUsage();
      const ok = await provider.requestCompact();
      if (ok && usage) {
        const newTokens = Math.max(0, Math.round(usage.usedTokens * 0.3));
        history.recordCompact({
          timestamp: Date.now(),
          method: 'manual',
          previousTokens: usage.usedTokens,
          newTokens,
          providerId: provider.id,
        });
      }
    });

    this.register('ai-context-monitor.summarize', async () => {
      const provider = providers.getActive();
      if (!provider || !provider.capabilities.canSummarize) {
        void vscode.window.showInformationMessage(
          'AI Context Monitor : aucun provider ne supporte le résumé.'
        );
        return;
      }
      const summary = await provider.requestSummary();
      if (summary) {
        history.recordSummary({
          timestamp: Date.now(),
          providerId: provider.id,
          tokenCount: engine.getTokenCounter().estimate(summary),
          preview: summary.slice(0, 120),
        });
        const doc = await vscode.workspace.openTextDocument({
          content: `# Résumé du contexte (${new Date().toLocaleString('fr-FR')})\n\n${summary}`,
          language: 'markdown',
        });
        await vscode.window.showTextDocument(doc, { preview: false });
      } else {
        void vscode.window.showInformationMessage('AI Context Monitor : aucun résumé disponible.');
      }
    });

    this.register('ai-context-monitor.block', async () => {
      const provider = providers.getActive();
      if (provider && provider.capabilities.canBlockSend) {
        await provider.blockSend('100% de contexte atteint — envoi bloqué');
      }
      void vscode.window
        .showWarningMessage(
          'AI Context Monitor : envoi bloqué (100% de contexte). Choisissez une action.',
          'Compact',
          'Résumer',
          'Sauvegarder le contexte'
        )
        .then((choice) => {
          if (choice === 'Compact') {
            void vscode.commands.executeCommand('ai-context-monitor.compact');
          } else if (choice === 'Résumer') {
            void vscode.commands.executeCommand('ai-context-monitor.summarize');
          } else if (choice === 'Sauvegarder le contexte') {
            void vscode.commands.executeCommand('ai-context-monitor.exportReport');
          }
        });
    });

    this.register('ai-context-monitor.unblock', () => {
      const provider = providers.getActive();
      if (provider && provider.capabilities.canBlockSend) {
        void provider.unblockSend();
      }
      alerts.unblock();
    });

    this.register('ai-context-monitor.checkpoint', async () => {
      const provider = providers.getActive();
      if (!provider || !provider.capabilities.canCheckpoint) {
        void vscode.window.showInformationMessage(
          'AI Context Monitor : aucun provider ne supporte les checkpoints.'
        );
        return;
      }
      const label = `checkpoint ${new Date().toLocaleTimeString('fr-FR')}`;
      const ok = await provider.createCheckpoint(label);
      if (ok) {
        history.recordCheckpoint({
          id: `cp-${Date.now()}`,
          timestamp: Date.now(),
          providerId: provider.id,
          usedTokens: engine.getLastUsage()?.usedTokens ?? 0,
          label,
        });
      }
    });

    this.register('ai-context-monitor.restoreCheckpoint', async () => {
      const checkpoints = history.getCheckpoints();
      if (checkpoints.length === 0) {
        void vscode.window.showInformationMessage(
          'AI Context Monitor : aucun checkpoint enregistré.'
        );
        return;
      }
      const provider = providers.getActive();
      if (!provider || !provider.capabilities.canCheckpoint) {
        return;
      }
      const selected = await vscode.window.showQuickPick(
        checkpoints
          .slice()
          .reverse()
          .map((cp) => ({
            label: cp.label,
            description: `${cp.usedTokens.toLocaleString()} tokens — ${new Date(cp.timestamp).toLocaleString('fr-FR')}`,
            id: cp.id,
          })),
        { placeHolder: 'Choisir un checkpoint à restaurer' }
      );
      if (selected) {
        await provider.restoreCheckpoint(selected.id);
      }
    });

    this.register('ai-context-monitor.openHistory', async () => {
      const history = options.history;
      const doc = await vscode.workspace.openTextDocument({
        content: buildHistoryReport(history),
        language: 'markdown',
      });
      await vscode.window.showTextDocument(doc, { preview: false });
    });

    this.register('ai-context-monitor.exportReport', async () => {
      const report = buildJsonReport(engine, history, providers, mcp);
      const uri = await vscode.window.showSaveDialog({
        defaultUri: vscode.Uri.joinPath(
          vscode.workspace.workspaceFolders?.[0]?.uri ?? vscode.Uri.file(''),
          `ai-context-monitor-${Date.now()}.json`
        ),
        filters: { JSON: ['json'] },
      });
      if (uri) {
        await vscode.workspace.fs.writeFile(uri, Buffer.from(report, 'utf-8'));
      }
    });

    this.register('ai-context-monitor.clearHistory', async () => {
      const choice = await vscode.window.showWarningMessage(
        "Effacer tout l'historique AI Context Monitor ?",
        { modal: true },
        'Effacer'
      );
      if (choice === 'Effacer') {
        history.clear();
      }
    });

    this.register('ai-context-monitor.toggleStatusBar', () => {
      if (settings.statusBar.show) {
        statusBar.hide();
        void vscode.workspace
          .getConfiguration('aiContextMonitor')
          .update('statusBar.show', false, vscode.ConfigurationTarget.Global);
      } else {
        statusBar.show();
        void vscode.workspace
          .getConfiguration('aiContextMonitor')
          .update('statusBar.show', true, vscode.ConfigurationTarget.Global);
      }
    });
  }

  private register(command: string, handler: (...args: unknown[]) => unknown): void {
    this.ctx.subscriptions.push(vscode.commands.registerCommand(command, handler));
  }
}

function buildJsonReport(
  engine: MonitorEngine,
  history: HistoryStore,
  providers: ProviderManager,
  mcp?: McpClient
): string {
  const active = providers.getActive();
  return JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      activeProvider: active ? { id: active.id, displayName: active.displayName } : null,
      context: engine.getLastUsage(),
      model: engine.getLastModel(),
      history: {
        snapshots: history.getSnapshots(),
        alerts: history.getAlerts(),
        compacts: history.getCompacts(),
        summaries: history.getSummaries(),
        checkpoints: history.getCheckpoints(),
        mcpCalls: history.getMcpCalls(),
      },
      mcp: mcp?.getMetrics() ?? null,
    },
    null,
    2
  );
}

function buildHistoryReport(history: HistoryStore): string {
  const lines: string[] = [];
  lines.push('# Historique AI Context Monitor');
  lines.push('');
  const snapshots = history.getSnapshots();
  lines.push(`## Snapshots (${snapshots.length})`);
  for (const s of snapshots.slice(-20)) {
    lines.push(
      `- ${new Date(s.timestamp).toLocaleString('fr-FR')} — ${s.percentage.toFixed(1)}% (${s.usedTokens.toLocaleString()} tokens)`
    );
  }
  lines.push('');
  lines.push(`## Compactages (${history.getCompacts().length})`);
  for (const c of history.getCompacts()) {
    lines.push(
      `- ${new Date(c.timestamp).toLocaleString('fr-FR')} — ${c.method} : ${c.previousTokens.toLocaleString()} → ${c.newTokens.toLocaleString()}`
    );
  }
  lines.push('');
  lines.push(`## Résumés (${history.getSummaries().length})`);
  for (const s of history.getSummaries().slice(-10)) {
    lines.push(
      `- ${new Date(s.timestamp).toLocaleString('fr-FR')} — ${s.tokenCount} tokens : ${s.preview}`
    );
  }
  lines.push('');
  lines.push(`## Checkpoints (${history.getCheckpoints().length})`);
  for (const cp of history.getCheckpoints()) {
    lines.push(`- ${cp.label} — ${new Date(cp.timestamp).toLocaleString('fr-FR')}`);
  }
  lines.push('');
  lines.push(`## Appels MCP (${history.getMcpCalls().length})`);
  for (const c of history.getMcpCalls().slice(-20)) {
    lines.push(
      `- ${new Date(c.timestamp).toLocaleString('fr-FR')} — ${c.tool} (${c.success ? 'ok' : 'echec'}, ${c.durationMs} ms)`
    );
  }
  return lines.join('\n');
}
