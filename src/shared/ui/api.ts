import type { NessadaiaApi } from '../../preload/api';

declare global {
  interface Window {
    nessadaia: NessadaiaApi;
  }
}

/** Ponte tipada para as portas de entrada das features (processo principal). */
export const api: NessadaiaApi = window.nessadaia;
