import type { IpcMain } from 'electron';
import { DomainError } from '@shared/domain/DomainError';
import { ipcChannel, type IpcResult } from './ipcContract';

type AnyService = Record<string, (...args: never[]) => unknown>;

/**
 * Adaptador de entrada (driving adapter): publica cada método do serviço
 * de aplicação como um handler IPC. Erros de domínio voltam como mensagem
 * amigável; erros inesperados são registrados e mascarados.
 */
export function registerIpcService<S extends object>(
  ipcMain: IpcMain,
  feature: string,
  methods: readonly (keyof S & string)[],
  service: S
): void {
  const target = service as unknown as AnyService;
  for (const method of methods) {
    const fn = target[method];
    if (typeof fn !== 'function') throw new Error(`Método ${feature}.${method} não implementado.`);
    ipcMain.handle(ipcChannel(feature, method), async (_event, ...args: unknown[]): Promise<IpcResult<unknown>> => {
      try {
        const data = await (fn as (...a: unknown[]) => unknown).apply(service, args);
        return { ok: true, data };
      } catch (error) {
        if (error instanceof DomainError) return { ok: false, error: error.message };
        console.error(`[ipc] ${feature}.${method} falhou:`, error);
        return { ok: false, error: 'Ocorreu um erro inesperado. Tente novamente.' };
      }
    });
  }
}
