import * as vscode from 'vscode';
import type { FileMetrics } from '../types/metrics';

export class FileWatcher implements vscode.Disposable {
  private filesSent = new Set<string>();
  private filesModified = new Set<string>();
  private disposable: vscode.Disposable;

  constructor() {
    this.disposable = vscode.workspace.onDidSaveTextDocument((doc) => {
      if (this.isTracked(doc)) {
        this.filesModified.add(doc.uri.fsPath);
        this.filesSent.add(doc.uri.fsPath);
      }
    });
  }

  private isTracked(doc: vscode.TextDocument): boolean {
    return doc.uri.scheme === 'file' && !doc.languageId.startsWith('log');
  }

  markFileSent(path: string): void {
    this.filesSent.add(path);
  }

  markFileModified(path: string): void {
    this.filesModified.add(path);
    this.filesSent.add(path);
  }

  getMetrics(): FileMetrics {
    return {
      filesSent: this.filesSent.size,
      filesModified: this.filesModified.size,
    };
  }

  reset(): void {
    this.filesSent.clear();
    this.filesModified.clear();
  }

  dispose(): void {
    this.disposable.dispose();
  }
}
