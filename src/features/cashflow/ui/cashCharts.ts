import { ArcElement, BarController, BarElement, CategoryScale, Chart, DoughnutController, Legend, LinearScale, Title, Tooltip } from 'chart.js';

Chart.register(BarController, BarElement, CategoryScale, LinearScale, DoughnutController, ArcElement, Legend, Title, Tooltip);

let balanceChart: Chart | null = null;
let expensesChart: Chart | null = null;

const TITLE_FONT = { size: 12, family: 'Inter', weight: 700 } as const;

/** Cores das fatias; repetem em ciclo quando há mais categorias que cores. */
const EXPENSE_COLORS = ['#6366F1', '#F59E0B', '#EC4899', '#14B8A6', '#8B5CF6', '#0EA5E9', '#84CC16', '#F97316', '#64748B', '#D946EF'];

/** Gráfico de barras (entradas x saídas) e rosca (gastos por categoria). */
export function renderCashCharts(totalIn: number, totalOut: number, expenses: { category: string; amount: number }[]): void {
  const balanceCanvas = document.getElementById('chart-cash-balance') as HTMLCanvasElement | null;
  const expensesCanvas = document.getElementById('chart-cash-expenses') as HTMLCanvasElement | null;
  if (!balanceCanvas || !expensesCanvas) return;

  balanceChart?.destroy();
  expensesChart?.destroy();

  balanceChart = new Chart(balanceCanvas, {
    type: 'bar',
    data: {
      labels: ['Entradas (Vendas)', 'Saídas (Custos)'],
      datasets: [{ label: 'Valor (R$)', data: [totalIn, totalOut], backgroundColor: ['#10B981', '#F43F5E'], borderRadius: 10, barThickness: 42 }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false }, title: { display: true, text: 'Entradas vs. Saídas (R$)', font: TITLE_FONT, color: '#334155' } },
      scales: {
        y: { beginAtZero: true, grid: { color: '#E2E8F0' }, ticks: { font: { size: 10 } } },
        x: { grid: { display: false }, ticks: { font: { size: 11, weight: 600 } } }
      }
    }
  });

  const hasExpenses = expenses.length > 0;
  expensesChart = new Chart(expensesCanvas, {
    type: 'doughnut',
    data: {
      labels: hasExpenses ? expenses.map((e) => e.category) : ['Sem despesas'],
      datasets: [
        {
          data: hasExpenses ? expenses.map((e) => e.amount) : [1],
          backgroundColor: hasExpenses ? expenses.map((_, i) => EXPENSE_COLORS[i % EXPENSE_COLORS.length]!) : ['#E2E8F0'],
          borderWidth: 2,
          borderColor: '#FFFFFF'
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '62%',
      plugins: {
        legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10, family: 'Inter' } } },
        title: { display: true, text: 'Gastos por Categoria', font: TITLE_FONT, color: '#334155' }
      }
    }
  });
}
