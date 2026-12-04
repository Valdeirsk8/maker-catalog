import type { LocalDate } from '@shared/domain/LocalDate';
import type { BackupDocument } from './BackupDocument';

/**
 * Dados fictícios exibidos na primeira execução (os mesmos do protótipo).
 * Os produtos vêm etiquetados para mostrar a diferença entre categoria (o que é)
 * e etiqueta (para quem ou quando); o Topo de Bolo fica sem etiqueta de propósito.
 */
export function buildDemoDocument(today: LocalDate): BackupDocument {
  const day = (offset: number) => today.addDays(offset).iso;
  return {
    isDemo: true,
    products: [
      { id: 'prod_1', name: 'Chaveiro Nome Personalizado 3D', category: 'Chaveiros', price: 12, image: '', desc: 'Chaveiro bicolor em relevo com argola reforçada. Escolha 2 cores!', internal: '35min | 12g PLA', tags: ['Lembrancinha', 'Aniversário'] },
      { id: 'prod_2', name: 'Kit de Colorir Reutilizável (4 Peças + Giz)', category: 'Kits', price: 38, image: '', desc: 'Kit completo lavável: 4 personagens 3D + caixinha de giz de cera + saquinho.', internal: '2h10m | 68g PLA', tags: ['Infantil'] },
      { id: 'prod_3', name: 'Topo de Bolo Temático Personalizado', category: 'Decoração', price: 32, image: '', desc: 'Nome e idade com acabamento impecável e haste para bolo. Reutilizável como decoração.', internal: '1h25m | 38g PLA' },
      { id: 'prod_4', name: 'Porta-Joias Organizador Minimalista', category: 'Utilidades', price: 45, image: '', desc: 'Porta-anéis e brincos com divisórias internas e tampa texturizada.', internal: '3h15m | 95g PLA', tags: ['Dia das Mães'] }
    ],
    customers: [
      { id: 'cli_1', name: 'Camila Andrade', phone: '11988887777', address: 'Rua das Acácias, 120, apto 32 - Vila Mariana, São Paulo' },
      { id: 'cli_2', name: 'Rafael Costa', phone: '11977776666', address: '' },
      { id: 'cli_3', name: 'Juliana Mendes', phone: '11966665555', address: 'Retira no ateliê' }
    ],
    orders: [
      {
        id: 'ord_1', customerId: 'cli_1', client: 'Camila Andrade', phone: '11988887777',
        items: [{ id: 'item_1', productId: 'prod_2', desc: 'Kit de Colorir Reutilizável (4 Peças + Giz)', qty: 2, amount: 76, added: day(-2) }],
        paid: 38, due: day(0), status: 'Imprimindo', notes: 'Tema Dinossauros e Unicórnio. Embalar para presente.'
      },
      {
        id: 'ord_2', customerId: 'cli_2', client: 'Rafael Costa', phone: '11977776666',
        items: [
          { id: 'item_2', productId: 'prod_1', desc: 'Chaveiro Nome Personalizado 3D', qty: 6, amount: 72, added: day(-1) },
          { id: 'item_3', productId: null, desc: 'Chaveiro com logo da empresa', qty: 4, amount: 28, added: day(0) }
        ],
        paid: 0, due: day(3), status: 'Aprovado / Na Fila', notes: 'Lembrancinha aniversário: 3 azul/branco e 3 rosa/branco.'
      },
      {
        id: 'ord_3', customerId: 'cli_3', client: 'Juliana Mendes', phone: '11966665555',
        items: [{ id: 'item_4', productId: 'prod_3', desc: 'Topo de Bolo Temático Personalizado', qty: 1, amount: 32, added: day(-4) }],
        paid: 32, due: day(-1), status: 'Pronto', notes: 'Nome: Heitor - 4 anos (Dourado e Preto).'
      }
    ],
    transactions: [
      { id: 'tx_1', type: 'entrada', category: 'Venda de Peça', desc: 'Sinal 50% - Camila Andrade (2 Kits Colorir)', amount: 38, date: day(-2) },
      { id: 'tx_2', type: 'entrada', category: 'Venda de Peça', desc: 'Topo de Bolo - Juliana Mendes', amount: 32, date: day(-1) },
      { id: 'tx_3', type: 'saida', category: 'Filamento PLA/PETG', desc: 'Rolo Filamento PLA Branco 1kg', amount: 108.9, date: day(-5) },
      { id: 'tx_4', type: 'saida', category: 'Argolas/Embalagens/Insumos', desc: 'Pacote 50 argolas chaveiro + saquinhos', amount: 24.5, date: day(-3) }
    ]
  };
}
