import * as vscode from 'vscode';
import type { ContextUsage, ModelInfo } from '../types/context';
import { formatTokens, formatPercent } from '../utils/format';
import { resolveStatusColor, type StatusColor } from '../utils/status';
import { Settings } from './settings';

const COLOR_GREEN = new vscode.ThemeColor('charts.green');
const COLOR_ORANGE = new vscode.ThemeColor('charts.orange');
const COLOR_RED = new vscode.ThemeColor('charts.red');

export class StatusBarController implements vscode.Disposable {
  private readonly item: vscode.StatusBarItem;
  private readonly settings: Settings;
  private lastColor: StatusColor | undefined;
  private hidden = false;

  constructor(settings: Settings) {
    this.settings = settings;
    this.item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
    this.item.name = 'AI Context Monitor';
    this.item.command = 'ai-context-monitor.openDashboard';
    this.item.tooltip = 'AI Context Monitor — cliquer pour ouvrir le Dashboard';
    if (settings.statusBar.show) {
      this.item.show();
    }
  }

  update(usage: ContextUsage, model: ModelInfo | null): void {
    if (this.hidden || !this.settings.statusBar.show) {
      return;
    }
    const color = resolveStatusColor(usage.percentage);
    this.item.color = this.resolveThemeColor(color);
    this.lastColor = color;

    const emoji = '🧠';
    const percent = formatPercent(usage.percentage);
    if (this.settings.statusBar.showTokens) {
      this.item.text = `${emoji} ${percent} | ${formatTokens(usage.usedTokens)} / ${formatTokens(usage.maxTokens)}`;
    } else {
      this.item.text = `${emoji} ${percent}`;
    }

    const modelLabel = model ? ` — ${model.displayName}` : '';
    this.item.tooltip = `AI Context Monitor\nContexte : ${formatPercent(
      usage.percentage
    )} (${usage.usedTokens.toLocaleString()} / ${usage.maxTokens.toLocaleString()} tokens)${modelLabel}`;
    this.item.show();
  }

  /** @deprecated utiliser resolveStatusColor (utils/status.ts) */
  resolveColor(percentage: number): StatusColor {
    return resolveStatusColor(percentage);
  }

  private resolveThemeColor(color: StatusColor): vscode.ThemeColor {
    switch (color) {
      case 'green':
        return COLOR_GREEN;
      case 'orange':
        return COLOR_ORANGE;
      case 'red':
        return COLOR_RED;
    }
  }

  getLastColor(): StatusColor | undefined {
    return this.lastColor;
  }

  hide(): void {
    this.hidden = true;
    this.item.hide();
  }

  show(): void {
    this.hidden = false;
    this.item.show();
  }

  dispose(): void {
    this.item.dispose();
  }
}
