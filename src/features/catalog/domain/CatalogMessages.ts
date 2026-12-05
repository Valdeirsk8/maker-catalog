import type { ProductProps } from './Product';

/**
 * O que os textos de venda podem ler do produto. Sem etiquetas nem anotações
 * internas: o tipo impede que elas cheguem à cliente.
 */
export type ProductForMessage = Pick<ProductProps, 'name' | 'category' | 'price' | 'description'>;

// Emojis em Unicode puro para evitar corrupção de encoding.
const SPARK = '\u2728';
const MEMO = '\uD83D\uDCDD';
const MONEY = '\uD83D\uDCB0';
const PALETTE = '\uD83C\uDFA8';
const BAG = '\uD83D\uDECD\uFE0F';
const PIN = '\uD83D\uDCCC';
const CHAT = '\uD83D\uDCAC';

/** Serviço de domínio: textos de venda do catálogo para WhatsApp/Instagram. `brandName` vazio = sem o nome do ateliê. */
export const CatalogMessages = {
  singleProduct(product: ProductForMessage, brandName = ''): string {
    let msg = `${SPARK} *${product.name}* ${SPARK}\n`;
    if (product.description) msg += `${MEMO} ${product.description}\n`;
    msg += `${MONEY} *Valor:* ${product.price.format()}\n`;
    msg += brandName ? `${PALETTE} _Feito sob encomenda na ${brandName}!_` : `${PALETTE} _Feito sob encomenda!_`;
    return msg;
  },

  /** Agrupa por categoria, na ordem do cadastro; categorias fora dele vão ao fim. */
  fullCatalog(products: readonly ProductForMessage[], categoryOrder: readonly string[], brandName = ''): string {
    const title = brandName ? `CATÁLOGO — ${brandName}` : 'CATÁLOGO';
    let msg = `${BAG} *${title}* ${BAG}\n_Peças personalizadas & kits exclusivos_\n\n`;
    const categories = [...new Set([...categoryOrder, ...products.map((p) => p.category)])];
    for (const category of categories) {
      const items = products.filter((p) => p.category === category);
      if (items.length === 0) continue;
      msg += `${PIN} *${category.toUpperCase()}*\n`;
      for (const item of items) {
        msg += `• *${item.name}* — *${item.price.format()}*\n`;
        if (item.description) msg += `  _${item.description}_\n`;
      }
      msg += '\n';
    }
    msg += `${CHAT} *Gostou de algum item? Me chame aqui para escolher as cores e encomendar!*`;
    return msg;
  }
};
