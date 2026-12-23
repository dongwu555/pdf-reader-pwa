// Compatibility polyfills for Android WebViews and OEM mobile browsers
// that do not yet implement newer TC39 APIs used by PDF.js v5+.

type MapLikeCtor = {
  prototype: {
    get(key: unknown): unknown;
    has(key: unknown): boolean;
    set(key: unknown, value: unknown): unknown;
    getOrInsert?: (key: unknown, defaultValue: unknown) => unknown;
    getOrInsertComputed?: (key: unknown, callbackfn: (key: unknown) => unknown) => unknown;
  };
};

function patchMapLike(Ctor: MapLikeCtor) {
  if (typeof Ctor.prototype.getOrInsert !== 'function') {
    Object.defineProperty(Ctor.prototype, 'getOrInsert', {
      configurable: true,
      writable: true,
      value(this: MapLikeCtor['prototype'], key: unknown, defaultValue: unknown) {
        if (this.has(key)) return this.get(key);
        this.set(key, defaultValue);
        return defaultValue;
      },
    });
  }

  if (typeof Ctor.prototype.getOrInsertComputed !== 'function') {
    Object.defineProperty(Ctor.prototype, 'getOrInsertComputed', {
      configurable: true,
      writable: true,
      value(
        this: MapLikeCtor['prototype'],
        key: unknown,
        callbackfn: (k: unknown) => unknown,
      ) {
        if (this.has(key)) return this.get(key);
        const value = callbackfn(key);
        this.set(key, value);
        return value;
      },
    });
  }
}

patchMapLike(Map as unknown as MapLikeCtor);
patchMapLike(WeakMap as unknown as MapLikeCtor);

const PromiseCtor = Promise as unknown as { withResolvers?: unknown };
if (typeof PromiseCtor.withResolvers !== 'function') {
  Object.defineProperty(Promise, 'withResolvers', {
    configurable: true,
    writable: true,
    value<T>() {
      let resolve!: (value: T | PromiseLike<T>) => void;
      let reject!: (reason?: unknown) => void;
      const promise = new Promise<T>((res, rej) => {
        resolve = res;
        reject = rej;
      });
      return { promise, resolve, reject };
    },
  });
}
