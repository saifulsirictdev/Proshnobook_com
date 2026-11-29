// Bounded, process-local LRU plus a small single-flight work queue. No source
// PDFs are retained, and failures never poison later retries.
export function createReadyCoverCache({
  maxEntries = 48, maxBytes = 12_000_000, ttlMs = 600_000,
  concurrency = 2, maxPending = 24, maxQueueWaitMs = 10_000,
} = {}) {
  const cache = new Map<string, { bytes: Uint8Array; until: number }>();
  const inFlight = new Map<string, Promise<Uint8Array>>();
  const queue: (() => void)[] = [];
  let active = 0, bytes = 0;
  function drop(key: string) {
    const old = cache.get(key);
    if (old) bytes -= old.bytes.byteLength;
    cache.delete(key);
  }
  function pump() {
    while (active < concurrency && queue.length) queue.shift()!();
  }
  return function cover(key: string, make: () => Promise<Uint8Array>) {
    const found = cache.get(key);
    if (found && found.until > Date.now()) {
      cache.delete(key); cache.set(key, found);
      return Promise.resolve(found.bytes);
    }
    if (found) drop(key);
    const running = inFlight.get(key);
    if (running) return running;
    if (inFlight.size >= maxPending) return Promise.reject(Error('Cover queue full'));
    const pending = new Promise<Uint8Array>((resolve, reject) => {
      const start = () => {
        clearTimeout(waiting);
        active++;
        Promise.resolve().then(make).then(result => {
          if (!result.byteLength || result.byteLength > 1_000_000) throw Error('Invalid cover size');
          if (result.byteLength <= maxBytes) {
            cache.set(key, { bytes: result, until: Date.now() + ttlMs });
            bytes += result.byteLength;
            while (cache.size > maxEntries || bytes > maxBytes) drop(cache.keys().next().value!);
          }
          return result;
        }).finally(() => {
          inFlight.delete(key); active--; pump();
        }).then(resolve, reject);
      };
      queue.push(start);
      const waiting = setTimeout(() => {
        const index = queue.indexOf(start);
        if (index < 0) return;
        queue.splice(index, 1);
        inFlight.delete(key);
        reject(Error('Cover queue timeout'));
      }, maxQueueWaitMs);
    });
    inFlight.set(key, pending);
    pump();
    return pending;
  };
}
