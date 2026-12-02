import type { IpcRenderer } from 'electron';
import { ipcChannel, type AsyncService, type IpcResult } from './ipcContract';

/** Cria, no preload, um proxy tipado que chama a porta de entrada no processo principal. */
export function createIpcClient<S extends object>(
  ipcRenderer: IpcRenderer,
  feature: string,
  methods: readonly (keyof S & string)[]
): AsyncService<S> {
  const client: Record<string, (...args: unknown[]) => Promise<unknown>> = {};
  for (const method of methods) {
    client[method] = async (...args: unknown[]) => {
      const result = (await ipcRenderer.invoke(ipcChannel(feature, method), ...args)) as IpcResult<unknown>;
      if (!result.ok) throw new Error(result.error);
      return result.data;
    };
  }
  return client as AsyncService<S>;
}
