import { lazy, type ComponentType } from "react";

const KEY = "stale-chunk-reload";
const CACHE_BUSTER = "app-reload";

type LazyComponent = ComponentType<Record<string, unknown>>;

function errorMessage(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`;
  return String(error);
}

/** Recarrega uma única vez quando a aba ainda aponta para arquivos de uma publicação anterior. */
export function reloadOnceForStaleChunk(): boolean {
  const currentBuildAttempt = sessionStorage.getItem(KEY);
  const currentUrl = new URL(window.location.href);

  if (currentBuildAttempt && currentUrl.searchParams.get(CACHE_BUSTER) === currentBuildAttempt) {
    return false;
  }

  const attempt = String(Date.now());
  sessionStorage.setItem(KEY, attempt);
  currentUrl.searchParams.set(CACHE_BUSTER, attempt);
  window.location.replace(currentUrl.toString());
  return true;
}

/** Libera uma futura recuperação depois que a nova versão permaneceu estável. */
export function markCurrentVersionAsLoaded(): void {
  const currentUrl = new URL(window.location.href);
  if (!currentUrl.searchParams.has(CACHE_BUSTER)) return;

  sessionStorage.removeItem(KEY);
  currentUrl.searchParams.delete(CACHE_BUSTER);
  window.history.replaceState(window.history.state, "", currentUrl.toString());
}

export function isChunkError(error: unknown): boolean {
  const message = errorMessage(error);
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|ChunkLoadError|Loading chunk [\w-]+ failed|Unable to preload CSS/i.test(message);
}

export function lazyWithRetry<T extends LazyComponent>(factory: () => Promise<{ default: T }>) {
  return lazy(async () => {
    try {
      return await factory();
    } catch (error) {
      if (isChunkError(error) && reloadOnceForStaleChunk()) {
        return new Promise<{ default: T }>(() => {});
      }
      throw error;
    }
  });
}
