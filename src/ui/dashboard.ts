import * as vscode from 'vscode';
import type { MonitorSnapshot } from '../core/monitor';
import type { HistoryStore } from '../core/history-store';
import type { Settings } from '../core/settings';
import { formatTokens, formatTokensFull, formatBytes, formatDuration } from '../utils/format';
import { generateLineChart, historyToChartPoints, usageBar } from './charts/charts';

interface DashboardPanelData {
  snapshot: MonitorSnapshot;
  history: HistoryStore;
  settings: Settings;
}

export class DashboardPanel {
  static readonly viewType = 'ai-context-monitor.dashboard';

  private static current: DashboardPanel | undefined;
  private readonly panel: vscode.WebviewPanel;
  private readonly disposables: vscode.Disposable[] = [];

  static show(data: DashboardPanelData): DashboardPanel {
    if (DashboardPanel.current) {
      DashboardPanel.current.panel.reveal(vscode.ViewColumn.One);
      return DashboardPanel.current;
    }
    const panel = vscode.window.createWebviewPanel(
      DashboardPanel.viewType,
      'AI Context Monitor',
      vscode.ViewColumn.One,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
      }
    );
    DashboardPanel.current = new DashboardPanel(panel, data);
    return DashboardPanel.current;
  }

  private constructor(panel: vscode.WebviewPanel, data: DashboardPanelData) {
    this.panel = panel;
    const extension = vscode.extensions.getExtension('radnex.ai-context-monitor');
    if (extension) {
      this.panel.iconPath = vscode.Uri.joinPath(
        extension.extensionUri,
        'resources',
        'icons',
        'activity.svg'
      );
    }

    this.render(data);

    this.panel.onDidDispose(() => {
      DashboardPanel.current = undefined;
    });

    this.panel.webview.onDidReceiveMessage(
      (message: { command?: string }) => {
        if (message.command === 'compact') {
          void vscode.commands.executeCommand('ai-context-monitor.compact');
        } else if (message.command === 'summarize') {
          void vscode.commands.executeCommand('ai-context-monitor.summarize');
        } else if (message.command === 'checkpoint') {
          void vscode.commands.executeCommand('ai-context-monitor.checkpoint');
        } else if (message.command === 'continue') {
          void vscode.commands.executeCommand('ai-context-monitor.unblock');
        } else if (message.command === 'save') {
          void vscode.commands.executeCommand('ai-context-monitor.exportReport');
        }
      },
      null,
      this.disposables
    );
  }

  update(snapshot: MonitorSnapshot, history: HistoryStore, settings: Settings): void {
    if (!this.panel.visible) {
      return;
    }
    this.render({ snapshot, history, settings });
  }

  private render(data: DashboardPanelData): void {
    const { snapshot, history } = data;
    const usage = snapshot.context;
    const memory = snapshot.memory;
    const response = snapshot.response;
    const files = snapshot.files;
    const mcp = snapshot.mcp;
    const rag = snapshot.rag;
    const model = snapshot.model;

    const contextChart = generateLineChart(historyToChartPoints(history.getSnapshots()), {
      color: 'var(--chart-context)',
    });
    const ramHistory = history
      .getSnapshots()
      .map((snap) => ({ label: '', value: snap.ramPercent }));
    const ramChart = generateLineChart(ramHistory, { color: 'var(--chart-ram)' });
    const timeHistory = history
      .getSnapshots()
      .map((snap) => ({ label: '', value: snap.responseTimeMs }));
    const timeChart = generateLineChart(timeHistory, { color: 'var(--chart-time)' });
    const tokenHistory = history
      .getSnapshots()
      .map((snap) => ({ label: '', value: snap.usedTokens }));
    const tokenChart = generateLineChart(tokenHistory, { color: 'var(--chart-tokens)' });

    const alerts = history.getAlerts();
    const compacts = history.getCompacts();
    const summaries = history.getSummaries();
    const mcpCalls = history.getMcpCalls();

    const alertColor =
      usage.percentage >= 85
        ? 'var(--danger)'
        : usage.percentage >= 60
          ? 'var(--warning)'
          : 'var(--success)';

    this.panel.webview.html = `
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy"
        content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline';">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>AI Context Monitor</title>
  <style>
    :root {
      --bg: #ffffff;
      --bg-card: #f6f8fa;
      --bg-hover: #eceff1;
      --text: #1f2328;
      --text-dim: #59636e;
      --border: #d1d9e0;
      --success: #2da44e;
      --warning: #bc4c00;
      --danger: #cf222e;
      --chart-context: #58a6ff;
      --chart-ram: #d2a8ff;
      --chart-time: #3fb950;
      --chart-tokens: #f0883e;
      --bar-empty: #d1d9e0;
      --shadow: 0 1px 3px rgba(31,35,40,.12);
    }
    body.vscode-dark {
      --bg: #0d1117;
      --bg-card: #161b22;
      --bg-hover: #1c2129;
      --text: #e6edf3;
      --text-dim: #8b949e;
      --border: #30363d;
      --bar-empty: #30363d;
      --shadow: 0 1px 3px rgba(0,0,0,.4);
    }
    * { box-sizing: border-box; }
    body { margin: 0; background: var(--bg); color: var(--text); font-family: -apple-system, "Segoe UI", Inter, sans-serif; }
    .wrap { padding: 20px; max-width: 960px; margin: 0 auto; }
    h1 { font-size: 18px; font-weight: 600; margin: 0 0 4px; }
    .sub { color: var(--text-dim); font-size: 12px; margin-bottom: 16px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 12px; }
    .card { background: var(--bg-card); border: 1px solid var(--border); border-radius: 10px; padding: 14px 16px; box-shadow: var(--shadow); }
    .card h2 { font-size: 11px; text-transform: uppercase; letter-spacing: .06em; color: var(--text-dim); margin: 0 0 10px; font-weight: 600; }
    .hero { display: flex; align-items: center; gap: 16px; }
    .gauge { position: relative; width: 92px; height: 92px; flex: 0 0 auto; }
    .gauge svg { transform: rotate(-90deg); }
    .gauge .val { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 20px; font-weight: 700; }
    .meta { font-size: 13px; line-height: 1.7; }
    .meta b { font-weight: 600; }
    .stat { display: flex; justify-content: space-between; align-items: baseline; padding: 6px 0; border-bottom: 1px solid var(--border); font-size: 13px; }
    .stat:last-child { border-bottom: none; }
    .stat .label { color: var(--text-dim); }
    .stat .value { font-weight: 600; font-variant-numeric: tabular-nums; }
    .usage-bar { display: flex; gap: 2px; margin: 8px 0; }
    .usage-bar-block { flex: 1; height: 10px; border-radius: 2px; }
    .chart-box { overflow-x: auto; }
    .chart-empty { color: var(--text-dim); font-size: 12px; padding: 24px 0; text-align: center; }
    .chart-label { fill: var(--text-dim); font-size: 9px; }
    .section { margin-top: 16px; }
    .section h2 { font-size: 13px; margin: 0 0 8px; }
    .list { max-height: 180px; overflow-y: auto; font-size: 12px; }
    .list-item { display: flex; justify-content: space-between; gap: 8px; padding: 4px 0; border-bottom: 1px solid var(--border); color: var(--text-dim); }
    .list-item .t { color: var(--text); }
    .badge { display: inline-block; padding: 1px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; }
    .badge.ok { background: var(--success); color: #fff; }
    .badge.warn { background: var(--warning); color: #fff; }
    .badge.err { background: var(--danger); color: #fff; }
    .badge.off { background: var(--bar-empty); color: var(--text); }
    .actions { display: flex; gap: 8px; margin-top: 16px; flex-wrap: wrap; }
    button { background: var(--bg-hover); color: var(--text); border: 1px solid var(--border); border-radius: 6px; padding: 6px 12px; font-size: 12px; cursor: pointer; transition: transform .1s ease, background .15s ease; }
    button:hover { background: var(--bg-hover); transform: translateY(-1px); }
    button.primary { background: var(--chart-context); border-color: var(--chart-context); color: #fff; }
    button.danger { background: var(--danger); border-color: var(--danger); color: #fff; }
    .fade { animation: fadeIn .25s ease; }
    @keyframes fadeIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
  </style>
</head>
<body class="vscode-${vscode.ColorThemeKind.Dark === vscode.window.activeColorTheme.kind ? 'dark' : 'light'}">
  <div class="wrap fade">
    <h1>🧠 AI Context Monitor</h1>
    <div class="sub">Modèle actif : <b>${model ? escapeHtml(model.displayName) : '—'}</b> · Provider : <b>${model ? escapeHtml(model.provider) : '—'}</b></div>

    <div class="grid">
      <div class="card" style="grid-column: 1 / -1;">
        <div class="hero">
          <div class="gauge">
            <svg width="92" height="92" viewBox="0 0 92 92">
              <circle cx="46" cy="46" r="38" stroke="var(--bar-empty)" stroke-width="10" fill="none"/>
              <circle cx="46" cy="46" r="38" stroke="${alertColor}" stroke-width="10" fill="none"
                      stroke-dasharray="${(usage.percentage / 100) * 239}" stroke-dashoffset="0" stroke-linecap="round"/>
            </svg>
            <div class="val">${usage.percentage.toFixed(0)}%</div>
          </div>
          <div class="meta" style="flex:1">
            <div>Contexte utilisé</div>
            <div style="font-size:20px;font-weight:700;margin:4px 0;">${formatTokensFull(usage.usedTokens)} / ${formatTokensFull(usage.maxTokens)} tokens</div>
            ${usageBar(usage.percentage)}
            <div>Contexte restant : <b>${formatTokens(usage.remainingTokens)} tokens</b></div>
          </div>
        </div>
      </div>

      <div class="card">
        <h2>Système</h2>
        <div class="stat"><span class="label">RAM utilisée</span><span class="value">${formatBytes(memory.ramUsedMB)} / ${formatBytes(memory.ramTotalMB)} (${memory.ramPercent.toFixed(0)}%)</span></div>
        <div class="stat"><span class="label">VRAM</span><span class="value">${memory.vramUsedMB !== undefined ? `${formatBytes(memory.vramUsedMB)}${memory.vramTotalMB ? ` / ${formatBytes(memory.vramTotalMB)}` : ''}` : 'N/A'}</span></div>
        <div class="stat"><span class="label">GPU</span><span class="value">${memory.gpuName ? escapeHtml(memory.gpuName) : 'N/A'}</span></div>
      </div>

      <div class="card">
        <h2>Requêtes</h2>
        <div class="stat"><span class="label">Nombre de requêtes</span><span class="value">${response.totalRequests}</span></div>
        <div class="stat"><span class="label">Temps moyen</span><span class="value">${formatDuration(response.averageResponseTimeMs)}</span></div>
        <div class="stat"><span class="label">Dernière réponse</span><span class="value">${response.lastResponseTimeMs !== undefined ? formatDuration(response.lastResponseTimeMs) : '—'}</span></div>
        <div class="stat"><span class="label">Tokens in / out</span><span class="value">${formatTokens(response.totalInputTokens)} / ${formatTokens(response.totalOutputTokens)}</span></div>
      </div>

      <div class="card">
        <h2>Fichiers</h2>
        <div class="stat"><span class="label">Fichiers envoyés au modèle</span><span class="value">${files.filesSent}</span></div>
        <div class="stat"><span class="label">Fichiers modifiés</span><span class="value">${files.filesModified}</span></div>
      </div>

      <div class="card">
        <h2>État</h2>
        <div class="stat"><span class="label">Statut du modèle</span><span class="value">${escapeHtml(snapshot.status.message ?? snapshot.status.state)}</span></div>
        <div class="stat"><span class="label">MCP</span><span class="value">${mcp.connected ? `<span class="badge ok">connecté</span> · ${mcp.totalCalls} appels` : '<span class="badge off">non détecté</span>'}</span></div>
        <div class="stat"><span class="label">RAG</span><span class="value">${rag.connected ? `<span class="badge ok">actif</span> · ${rag.documentsIndexed} docs` : '<span class="badge off">inactif</span>'}</span></div>
      </div>
    </div>

    <div class="section">
      <h2>Historique de consommation du contexte</h2>
      <div class="card chart-box">${contextChart}</div>
    </div>

    <div class="section grid">
      <div class="card"><h2>RAM</h2><div class="chart-box">${ramChart}</div></div>
      <div class="card"><h2>Temps de réponse</h2><div class="chart-box">${timeChart}</div></div>
      <div class="card"><h2>Tokens</h2><div class="chart-box">${tokenChart}</div></div>
    </div>

    <div class="section grid">
      <div class="card">
        <h2>Compactages (${compacts.length})</h2>
        <div class="list">
          ${
            compacts.length === 0
              ? '<div class="chart-empty">Aucun compactage</div>'
              : compacts
                  .slice(-10)
                  .reverse()
                  .map(
                    (c) => `
            <div class="list-item"><span class="t">${c.method === 'auto' ? 'Auto' : 'Manuel'}</span>
            <span>${formatTokens(c.previousTokens)} → ${formatTokens(c.newTokens)} · ${new Date(c.timestamp).toLocaleTimeString('fr-FR')}</span></div>`
                  )
                  .join('')
          }
        </div>
      </div>
      <div class="card">
        <h2>Résumés (${summaries.length})</h2>
        <div class="list">
          ${
            summaries.length === 0
              ? '<div class="chart-empty">Aucun résumé</div>'
              : summaries
                  .slice(-5)
                  .reverse()
                  .map(
                    (s) => `
            <div class="list-item"><span class="t">${escapeHtml(s.preview)}…</span><span>${formatTokens(s.tokenCount)}</span></div>`
                  )
                  .join('')
          }
        </div>
      </div>
      <div class="card">
        <h2>Appels MCP (${mcpCalls.length})</h2>
        <div class="list">
          ${
            mcpCalls.length === 0
              ? '<div class="chart-empty">Aucun appel MCP</div>'
              : mcpCalls
                  .slice(-8)
                  .reverse()
                  .map(
                    (c) => `
            <div class="list-item"><span class="t">${escapeHtml(c.tool)}</span>
            <span>${c.success ? '✓' : '✗'} ${formatDuration(c.durationMs)} · ${new Date(c.timestamp).toLocaleTimeString('fr-FR')}</span></div>`
                  )
                  .join('')
          }
        </div>
      </div>
      <div class="card">
        <h2>Alertes (${alerts.length})</h2>
        <div class="list">
          ${
            alerts.length === 0
              ? '<div class="chart-empty">Aucune alerte</div>'
              : alerts
                  .slice(-8)
                  .reverse()
                  .map(
                    (a) => `
            <div class="list-item"><span class="t">${a.level}</span><span>${a.percentage.toFixed(0)}% · ${new Date(a.timestamp).toLocaleTimeString('fr-FR')}</span></div>`
                  )
                  .join('')
          }
        </div>
      </div>
    </div>

    <div class="actions">
      <button class="primary" data-cmd="compact">Compact</button>
      <button data-cmd="summarize">Résumer</button>
      <button data-cmd="checkpoint">Checkpoint</button>
      <button data-cmd="continue">Continuer</button>
      <button data-cmd="save">Sauvegarder le contexte</button>
    </div>
  </div>
  <script>
    (function () {
      document.querySelectorAll('button[data-cmd]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const vscodeApi = acquireVsCodeApi();
          vscodeApi.postMessage({ command: btn.getAttribute('data-cmd') });
        });
      });
    })();
  </script>
</body>
</html>`;

    function escapeHtml(text: string): string {
      return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }
  }

  dispose(): void {
    this.panel.dispose();
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}
