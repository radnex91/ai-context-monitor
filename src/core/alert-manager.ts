import * as vscode from 'vscode';
import type { ContextUsage } from '../types/context';
import type { AlertLevel } from '../types/events';
import type { AlertRecord } from '../types/metrics';
import { Settings } from './settings';
import { EventBus } from './event-bus';

export class AlertManager implements vscode.Disposable {
  private readonly settings: Settings;
  private readonly bus: EventBus;
  private readonly history: import('./history-store').HistoryStore;
  private lastLevel: AlertLevel | undefined;
  private blocked = false;

  constructor(settings: Settings, bus: EventBus, history: import('./history-store').HistoryStore) {
    this.settings = settings;
    this.bus = bus;
    this.history = history;
  }

  evaluate(usage: ContextUsage): void {
    const level = this.resolveLevel(usage.percentage);
    if (level === this.lastLevel) {
      return;
    }
    this.lastLevel = level;

    const record: AlertRecord = {
      timestamp: Date.now(),
      level,
      percentage: usage.percentage,
    };
    this.history.recordAlert(record);
    this.bus.publish({ type: 'alert', level, usage });

    if (this.settings.alerts.notifications && level !== 'info') {
      this.notify(level, usage);
    }

    if (usage.percentage >= 100) {
      this.block(usage);
    }
  }

  private resolveLevel(percentage: number): AlertLevel {
    const { criticalThreshold, warningThreshold, infoThreshold } = this.settings.alerts;
    if (percentage >= 100) {
      return 'blocked';
    }
    if (percentage >= criticalThreshold) {
      return 'critical';
    }
    if (percentage >= warningThreshold) {
      return 'warning';
    }
    if (percentage >= infoThreshold) {
      return 'info';
    }
    return 'info';
  }

  private notify(_level: AlertLevel, usage: ContextUsage): void {
    const message = `Contexte à ${usage.percentage.toFixed(0)}% (${usage.usedTokens.toLocaleString()} / ${usage.maxTokens.toLocaleString()} tokens)`;
    void vscode.window
      .showWarningMessage(`AI Context Monitor — ${message}`, 'Ouvrir le Dashboard')
      .then((choice) => {
        if (choice === 'Ouvrir le Dashboard') {
          void vscode.commands.executeCommand('ai-context-monitor.openDashboard');
        }
      });
  }

  private block(_usage: ContextUsage): void {
    if (this.blocked || !this.settings.alerts.autoBlockAt100) {
      return;
    }
    this.blocked = true;
    this.bus.publish({ type: 'blocked' });
    void vscode.commands.executeCommand('ai-context-monitor.block');
  }

  unblock(): void {
    this.blocked = false;
    this.lastLevel = undefined;
    this.bus.publish({ type: 'unblocked' });
  }

  reset(): void {
    this.blocked = false;
    this.lastLevel = undefined;
  }

  isBlocked(): boolean {
    return this.blocked;
  }

  dispose(): void {
    // nothing to release: bus owned by engine
  }
}
