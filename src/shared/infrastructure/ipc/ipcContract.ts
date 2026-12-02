/**
 * Contrato de transporte entre o processo de renderização (UI) e o processo
 * principal (aplicação). Cada feature expõe uma "porta de entrada" (service)
 * cujos métodos viram canais IPC no formato `feature:metodo`.
 */
export type IpcResult<T> = { ok: true; data: T } | { ok: false; error: string };

export function ipcChannel(feature: string, method: string): string {
  return `${feature}:${method}`;
}

/** Transforma uma interface de serviço síncrona/assíncrona na versão assíncrona usada pela UI. */
export type AsyncService<S> = {
  [K in keyof S]: S[K] extends (...args: infer A) => infer R ? (...args: A) => Promise<Awaited<R>> : never;
};
