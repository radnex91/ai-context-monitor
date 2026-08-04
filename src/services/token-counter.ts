export class TokenCounter {
  constructor(private readonly charsPerToken = 4) {}

  estimate(text: string): number {
    if (!text) {
      return 0;
    }
    return Math.max(1, Math.round(text.length / this.charsPerToken));
  }

  estimateFile(_path: string, content: string): number {
    if (!content) {
      return 0;
    }
    const codeHeuristic = (content.match(/[{}()[\];]/g) ?? []).length;
    const base = content.length / this.charsPerToken;
    const adjusted = base + codeHeuristic * 0.5;
    return Math.max(1, Math.round(adjusted));
  }

  estimateFiles(files: Array<{ path: string; content: string }>): number {
    return files.reduce((sum, file) => sum + this.estimateFile(file.path, file.content), 0);
  }
}
