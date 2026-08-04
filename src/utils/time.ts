export function now(): number {
  return Date.now();
}

export function timestampToISO(timestamp: number): string {
  return new Date(timestamp).toISOString();
}

export function formatTimestamp(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
