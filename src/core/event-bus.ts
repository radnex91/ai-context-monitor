import * as vscode from 'vscode';
import type { MonitorEvent } from '../types/events';

export class EventBus {
  private readonly emitter = new vscode.EventEmitter<MonitorEvent>();

  readonly onEvent: vscode.Event<MonitorEvent> = this.emitter.event;

  publish(event: MonitorEvent): void {
    this.emitter.fire(event);
  }

  dispose(): void {
    this.emitter.dispose();
  }
}
