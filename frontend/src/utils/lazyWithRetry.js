import { lazy } from "react";

const CHUNK_ERROR_RE =
  /Failed to fetch dynamically imported module|ChunkLoadError|Importing a module script failed|Loading chunk/i;

export function lazyWithRetry(importer) {
  return lazy(async () => {
    try {
      const mod = await importer();
      sessionStorage.removeItem("astra_chunk_reloaded");
      return mod;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err || "");
      const name = err instanceof Error ? err.name : "";
      const isChunkError = CHUNK_ERROR_RE.test(msg) || CHUNK_ERROR_RE.test(name);

      if (isChunkError && !sessionStorage.getItem("astra_chunk_reloaded")) {
        sessionStorage.setItem("astra_chunk_reloaded", "true");
        window.location.reload();
        return new Promise(() => {});
      }
      throw err;
    }
  });
}
