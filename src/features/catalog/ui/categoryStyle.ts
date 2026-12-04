/** Cores de uma categoria no card (selo e foto ausente) e na lista do cadastro. */
export interface CategoryStyle {
  /** Classes Tailwind do selo no card. */
  badge: string;
  /** Classe Tailwind da bolinha no cadastro de categorias. */
  dot: string;
  /** Fundo e traço do desenho quando o produto não tem foto. */
  bg: string;
  stroke: string;
  /** Texto do desenho quando o produto não tem foto. */
  label: string;
}

/** As categorias padrão mantêm as cores que sempre tiveram. */
const DEFAULTS: Record<string, CategoryStyle> = {
  Chaveiros: { badge: 'bg-indigo-50 text-indigo-700 border-indigo-100', dot: 'bg-indigo-500', bg: '#EEF2FF', stroke: '#4F46E5', label: 'Chaveiro 3D' },
  Kits: { badge: 'bg-emerald-50 text-emerald-700 border-emerald-100', dot: 'bg-emerald-500', bg: '#ECFDF5', stroke: '#059669', label: 'Kit Exclusivo' },
  Decoração: { badge: 'bg-amber-50 text-amber-700 border-amber-100', dot: 'bg-amber-500', bg: '#FFFBEB', stroke: '#D97706', label: 'Decoração 3D' },
  Utilidades: { badge: 'bg-slate-100 text-slate-700 border-slate-200', dot: 'bg-slate-500', bg: '#F1F5F9', stroke: '#475569', label: 'Utilidade 3D' }
};

/** Paleta das categorias criadas pela usuária (sem repetir as das padrão). */
const PALETTE: Omit<CategoryStyle, 'label'>[] = [
  { badge: 'bg-rose-50 text-rose-700 border-rose-100', dot: 'bg-rose-500', bg: '#FFF1F2', stroke: '#E11D48' },
  { badge: 'bg-sky-50 text-sky-700 border-sky-100', dot: 'bg-sky-500', bg: '#F0F9FF', stroke: '#0284C7' },
  { badge: 'bg-violet-50 text-violet-700 border-violet-100', dot: 'bg-violet-500', bg: '#F5F3FF', stroke: '#7C3AED' },
  { badge: 'bg-teal-50 text-teal-700 border-teal-100', dot: 'bg-teal-500', bg: '#F0FDFA', stroke: '#0D9488' },
  { badge: 'bg-orange-50 text-orange-700 border-orange-100', dot: 'bg-orange-500', bg: '#FFF7ED', stroke: '#EA580C' },
  { badge: 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-100', dot: 'bg-fuchsia-500', bg: '#FDF4FF', stroke: '#C026D3' },
  { badge: 'bg-lime-50 text-lime-700 border-lime-100', dot: 'bg-lime-500', bg: '#F7FEE7', stroke: '#65A30D' },
  { badge: 'bg-cyan-50 text-cyan-700 border-cyan-100', dot: 'bg-cyan-500', bg: '#ECFEFF', stroke: '#0891B2' }
];

/** A mesma categoria tem sempre a mesma cor, mesmo depois de reiniciar o app. */
function hash(text: string): number {
  let h = 0;
  for (const ch of text.toLocaleLowerCase('pt-BR')) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return h;
}

export function categoryStyle(category: string): CategoryStyle {
  return DEFAULTS[category] ?? { ...PALETTE[hash(category) % PALETTE.length]!, label: category || 'Produto 3D' };
}
