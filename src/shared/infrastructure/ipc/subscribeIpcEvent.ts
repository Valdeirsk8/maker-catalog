import type { IpcRenderer, IpcRendererEvent } from 'electron';
import { ipcEventChannel } from './ipcContract';

/**
 * Cria, no preload, a inscrição em um evento do processo principal.
 * Só o dado chega à UI (o objeto `event` do Electron não atravessa a ponte).
 * Devolve a função que cancela a inscrição.
 */
export function subscribeIpcEvent<T>(ipcRenderer: IpcRenderer, feature: string, event: string) {
  return (listener: (payload: T) => void): (() => void) => {
    const channel = ipcEventChannel(feature, event);
    const handler = (_event: IpcRendererEvent, payload: T) => listener(payload);
    ipcRenderer.on(channel, handler);
    return () => void ipcRenderer.removeListener(channel, handler);
  };
}
