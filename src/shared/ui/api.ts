import type { MakerCatalogApi } from '../../preload/api';

declare global {
  interface Window {
    makerCatalog: MakerCatalogApi;
  }
}

/** Ponte tipada para as portas de entrada das features (processo principal). */
export const api: MakerCatalogApi = window.makerCatalog;
