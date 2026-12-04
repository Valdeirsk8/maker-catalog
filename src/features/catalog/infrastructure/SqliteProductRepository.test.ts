import { describe, expect, it, vi } from 'vitest';
import { Money } from '@shared/domain/Money';
import { SqliteDatabase } from '@shared/infrastructure/sqlite/SqliteDatabase';
import { Product } from '../domain/Product';
import { SqliteProductRepository } from './SqliteProductRepository';

const product = (id: string, tags: string[]) =>
  Product.create({ id, name: `Produto ${id}`, category: 'Chaveiros', price: Money.fromReais(10), image: '', description: '', internalNotes: '', tags });

describe('SqliteProductRepository (etiquetas)', () => {
  it('lê todos os produtos com as etiquetas em 2 consultas fixas, na ordem gravada', () => {
    const db = SqliteDatabase.open(':memory:');
    const repo = new SqliteProductRepository(db);
    for (let i = 1; i <= 5; i++) repo.save(product(`p${i}`, [`Z${i}`, 'Natal', `A${i}`]));
    const all = vi.spyOn(db, 'all');
    const found = repo.findAll();
    expect(all).toHaveBeenCalledTimes(2);
    expect(found.map((p) => p.tags)).toEqual([5, 4, 3, 2, 1].map((i) => [`Z${i}`, 'Natal', `A${i}`]));
  });

  it('editar o produto (ON CONFLICT) não perde as etiquetas e grava a chave sem acento', () => {
    const db = SqliteDatabase.open(':memory:');
    const repo = new SqliteProductRepository(db);
    repo.save(product('p1', ['Páscoa', 'Natal']));
    const p = repo.findById('p1')!;
    p.update({ ...p.toProps(), name: 'Novo nome' });
    repo.save(p);
    expect(repo.findById('p1')?.tags).toEqual(['Páscoa', 'Natal']);
    expect(db.all('SELECT tag, tag_key, position FROM product_tags ORDER BY position')).toEqual([
      { tag: 'Páscoa', tag_key: 'pascoa', position: 1 },
      { tag: 'Natal', tag_key: 'natal', position: 2 }
    ]);
  });

  it('produto e etiquetas na mesma transação: uma falha desfaz tudo', () => {
    const db = SqliteDatabase.open(':memory:');
    const repo = new SqliteProductRepository(db);
    repo.save(product('p1', ['Natal']));
    expect(() =>
      db.run(() => {
        repo.save(product('p1', ['Infantil', 'Lembrancinha']));
        throw new Error('falhou depois');
      })
    ).toThrow('falhou depois');
    expect(repo.findById('p1')?.tags).toEqual(['Natal']);
  });

  it('excluir produtos (um ou todos) leva as etiquetas junto, sem linhas soltas', () => {
    const db = SqliteDatabase.open(':memory:');
    const repo = new SqliteProductRepository(db);
    repo.save(product('p1', ['Natal']));
    repo.save(product('p2', ['Natal', 'Infantil']));
    repo.delete('p1');
    expect(db.get('SELECT COUNT(*) AS n FROM product_tags')).toEqual({ n: 2 });
    repo.deleteAll();
    expect(db.get('SELECT COUNT(*) AS n FROM product_tags')).toEqual({ n: 0 });
  });
});
