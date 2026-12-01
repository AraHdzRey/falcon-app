export function createSingleFlight<K, V>() {
  const pending = new Map<K, Promise<V>>();
  return {
    run(key: K, request: () => Promise<V>): Promise<V> {
      const existing = pending.get(key);
      if (existing) return existing;
      const promise = request();
      pending.set(key, promise);
      void promise.then(
        () => { if (pending.get(key) === promise) pending.delete(key); },
        () => { if (pending.get(key) === promise) pending.delete(key); },
      );
      return promise;
    },
    clear() { pending.clear(); },
  };
}
