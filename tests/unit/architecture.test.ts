import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Regras da arquitetura hexagonal, verificadas nos imports do código-fonte:
 *  - domain: não conhece aplicação, infraestrutura, UI, Electron nem Node.
 *  - application: não conhece infraestrutura, UI nem Electron (só portas).
 *  - ui: fala com o processo principal apenas pela ponte; nunca importa infraestrutura/Electron/Node.
 */
const ROOT = join(__dirname, '..', '..', 'src');

function filesIn(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? filesIn(full) : full.endsWith('.ts') && !full.endsWith('.test.ts') ? [full] : [];
  });
}

function imports(file: string): { spec: string; typeOnly: boolean }[] {
  const source = readFileSync(file, 'utf-8');
  return [...source.matchAll(/^import\s+(type\s+)?[^'"]*?from\s+'([^']+)'/gm)].map((m) => ({ spec: m[2]!, typeOnly: !!m[1] }));
}

const layerOf = (file: string) => relative(ROOT, file).split(sep);

const all = filesIn(ROOT);
const inLayer = (layer: string) => all.filter((f) => layerOf(f).includes(layer) && (layerOf(f)[0] === 'features' || layerOf(f)[0] === 'shared'));

function violations(files: string[], forbidden: RegExp, allowTypeOnly = false): string[] {
  return files.flatMap((f) =>
    imports(f)
      .filter((i) => forbidden.test(i.spec) && !(allowTypeOnly && i.typeOnly))
      .map((i) => `${relative(ROOT, f)} -> ${i.spec}`)
  );
}

describe('Arquitetura hexagonal', () => {
  it('o domínio é puro', () => {
    expect(violations(inLayer('domain'), /(\/application\/|\/infrastructure\/|\/ui\/|^electron$|^node:)/)).toEqual([]);
  });

  it('a aplicação depende só de portas (sem infraestrutura, UI ou Electron)', () => {
    expect(violations(inLayer('application'), /(\/infrastructure\/|\/ui\/|^electron$|^node:)/)).toEqual([]);
  });

  it('a UI não acessa infraestrutura, Electron nem Node', () => {
    const ui = [...inLayer('ui'), ...filesIn(join(ROOT, 'renderer'))];
    expect(violations(ui, /(\/infrastructure\/|^electron$|^node:)/, true)).toEqual([]);
  });

  it('a UI só importa tipos da camada de aplicação (o resto passa pela ponte IPC)', () => {
    const ui = [...inLayer('ui'), ...filesIn(join(ROOT, 'renderer'))];
    expect(violations(ui, /\/application\//, true)).toEqual([]);
  });

  it('uma feature não usa a infraestrutura ou a UI de outra feature', () => {
    const features = readdirSync(join(ROOT, 'features'));
    const crossing = all
      .filter((f) => layerOf(f)[0] === 'features')
      .flatMap((f) => {
        const own = layerOf(f)[1];
        return imports(f)
          .filter((i) => features.some((other) => other !== own && new RegExp(`(features/|\.\./)${other}/(infrastructure|ui)/`).test(i.spec)))
          .map((i) => `${relative(ROOT, f)} -> ${i.spec}`);
      });
    expect(crossing).toEqual([]);
  });

  it('Clientes não depende de Pedidos (Pedidos usa Clientes; os contadores vêm por uma porta)', () => {
    const customers = all.filter((f) => layerOf(f)[0] === 'features' && layerOf(f)[1] === 'customers');
    expect(customers.length).toBeGreaterThan(0);
    expect(violations(customers, /(features\/|\.\.\/)orders\//)).toEqual([]);
  });

  it('Seleções e Dados do ateliê são features próprias; Catálogo, Pedidos e Ateliê não dependem de Seleções', () => {
    const features = readdirSync(join(ROOT, 'features'));
    expect(features).toEqual(expect.arrayContaining(['atelier', 'selections']));
    const of = (feature: string) => all.filter((f) => layerOf(f)[0] === 'features' && layerOf(f)[1] === feature);
    for (const feature of ['catalog', 'orders', 'customers', 'atelier']) {
      expect(of(feature).length, feature).toBeGreaterThan(0);
      expect(violations(of(feature), /(features\/|\.\.\/)selections\//), feature).toEqual([]);
    }
    // O ateliê é um núcleo pequeno: não conhece catálogo, pedidos nem clientes.
    expect(violations(of('atelier'), /(features\/|\.\.\/)(catalog|orders|customers)\//)).toEqual([]);
  });

  it('cada feature segue a organização feature-first', () => {
    for (const feature of readdirSync(join(ROOT, 'features'))) {
      const layers = readdirSync(join(ROOT, 'features', feature));
      expect(layers, feature).toEqual(expect.arrayContaining(['application', 'domain']));
      expect(layers.every((l) => ['application', 'domain', 'infrastructure', 'ui'].includes(l)), feature).toBe(true);
    }
  });
});
