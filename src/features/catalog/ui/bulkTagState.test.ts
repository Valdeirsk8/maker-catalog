import { describe, expect, it } from 'vitest';
import { nextTagState, type TagState } from './bulkTagState';

const cycle = (initial: TagState, clicks: number) => {
  const row = { initial, state: initial };
  const seen: TagState[] = [];
  for (let i = 0; i < clicks; i++) seen.push((row.state = nextTagState(row)));
  return seen;
};

describe('Etiquetar em lote: ciclo do clique', () => {
  it('"alguns" passa por todos e nenhum e volta ao original', () => {
    expect(cycle('some', 3)).toEqual(['all', 'none', 'some']);
  });

  it('"todos" e "nenhum" alternam entre si', () => {
    expect(cycle('all', 3)).toEqual(['none', 'all', 'none']);
    expect(cycle('none', 2)).toEqual(['all', 'none']);
  });
});
