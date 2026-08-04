import * as vscode from 'vscode';
import type { IContextProvider, ProviderCapabilities, ProviderSnapshot } from '../types/provider';
import type { ContextUsage, ModelInfo } from '../types/context';

export abstract class BaseProvider implements IContextProvider {
  abstract readonly id: string;
  abstract readonly displayName: string;

  protected active = false;
  protected subscriptions: vscode.Disposable[] = [];

  abstract get capabilities(): ProviderCapabilities;

  get isActive(): boolean {
    return this.active;
  }

  async activate(): Promise<void> {
    this.active = true;
  }

  async deactivate(): Promise<void> {
    this.active = false;
    for (const sub of this.subscriptions) {
      sub.dispose();
    }
    this.subscriptions = [];
  }

  abstract getSnapshot(): Promise<ProviderSnapshot>;

  abstract getActiveModel(): Promise<ModelInfo | null>;

  abstract getContextUsage(): Promise<ContextUsage | null>;

  async requestCompact(): Promise<boolean> {
    return false;
  }

  async requestSummary(): Promise<string | null> {
    return null;
  }

  async createCheckpoint(_label?: string): Promise<boolean> {
    return false;
  }

  async restoreCheckpoint(_id?: string): Promise<boolean> {
    return false;
  }

  async blockSend(_reason: string): Promise<void> {
    // no-op par défaut
  }

  async unblockSend(): Promise<void> {
    // no-op par défaut
  }

  dispose(): void {
    void this.deactivate();
  }
}
