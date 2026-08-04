import type { IContextProvider } from '../types/provider';

export class ProviderManager implements Disposable {
  private readonly providers = new Map<string, IContextProvider>();
  private activeProviderId: string | undefined;

  register(provider: IContextProvider): void {
    this.providers.set(provider.id, provider);
  }

  async activateAll(): Promise<void> {
    for (const provider of this.providers.values()) {
      try {
        await provider.activate();
      } catch {
        // provider non disponible, on continue avec les autres
      }
    }
  }

  async deactivateAll(): Promise<void> {
    for (const provider of this.providers.values()) {
      try {
        await provider.deactivate();
      } catch {
        // ignore
      }
    }
  }

  getActive(): IContextProvider | undefined {
    if (this.activeProviderId) {
      return this.providers.get(this.activeProviderId);
    }
    return [...this.providers.values()].find((p) => p.isActive);
  }

  setActive(providerId: string): void {
    if (this.providers.has(providerId)) {
      this.activeProviderId = providerId;
    }
  }

  getAll(): IContextProvider[] {
    return [...this.providers.values()];
  }

  getActiveProviders(): IContextProvider[] {
    return this.getAll().filter((p) => p.isActive);
  }

  dispose(): void {
    void this.deactivateAll();
    this.providers.clear();
  }
}

interface Disposable {
  dispose(): void;
}
