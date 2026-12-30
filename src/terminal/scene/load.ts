// Une scène est un module WebAssembly compilé depuis « scenes/ ». Voir l'ADR 0012.

export interface Scene {
  call: (name: string, ...args: Array<number>) => number;
  view: (offset: number, length: number) => Uint8Array;
}

type Exported = (...args: Array<number>) => number;

const isFunction = (value: unknown): value is Exported => {
  return typeof value === "function";
};

export const openScene = async (response: Response): Promise<Scene> => {
  if (!response.ok) {
    throw new Error(`Le module de la scène répond ${response.status}`);
  }

  const { instance } = await WebAssembly.instantiate(await response.arrayBuffer()),
    { memory } = instance.exports;

  if (!(memory instanceof WebAssembly.Memory)) {
    throw new TypeError("Le module de la scène n'exporte pas de mémoire");
  }

  return {
    call: (name, ...args) => {
      const target = instance.exports[name];

      if (!isFunction(target)) {
        throw new TypeError(`Le module de la scène n'exporte pas ${name}`);
      }

      return target(...args);
    },
    // La mémoire peut grandir pendant un appel, ce qui détache toute vue antérieure.
    view: (offset, length) => {
      return new Uint8Array(memory.buffer, offset, length);
    },
  };
};
