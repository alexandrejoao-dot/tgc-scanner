import test from 'node:test';
import assert from 'node:assert/strict';
import { avaliar, movimentos, resumir, validarExemplar } from '../lib/portefolio.js';

const item = (extra) => ({
  id: 'x', jogo: 'magic', provider_id: 'a', nome: 'Carta', foil: false, estado: 'NM', quantidade: 1,
  categoria: 'hold', preco_mercado_eur: '10.00', avaliacao_manual_eur: null, ...extra,
});

test('usa o preço de mercado em bom estado, vezes a quantidade', () => {
  assert.equal(avaliar(item({ quantidade: 3 })).valor_total, 30);
});

test('estado baixo sem avaliação manual não conta como Near Mint', () => {
  const v = avaliar(item({ estado: 'PO' }));
  assert.equal(v.valor_total, null);
  assert.equal(v.origem_valor, 'por_avaliar');
});

test('a avaliação manual prevalece, mesmo a zero', () => {
  assert.equal(avaliar(item({ estado: 'PO', avaliacao_manual_eur: '4.50' })).valor_total, 4.5);
  assert.equal(avaliar(item({ avaliacao_manual_eur: 0 })).valor_total, 0);
});

test('a Collection conta cartas mas não entra no valor', () => {
  const r = resumir([
    item({ categoria: 'diamond', preco_mercado_eur: 75 }),
    item({ categoria: 'sell', preco_mercado_eur: 25 }),
    item({ categoria: 'collection', preco_mercado_eur: 500, quantidade: 2 }),
    item({ estado: 'GD' }),
  ]);
  assert.equal(r.valor, 100);
  assert.equal(r.cartas, 5);
  assert.equal(r.colecao.valor, 1000);
  assert.equal(r.venda.valor, 25);
  assert.equal(r.concentracao_diamond, 75);
  assert.equal(r.por_avaliar, 1);
});

test('movimentos ignoram cartas de cêntimos e não repetem exemplares', () => {
  const ref = (provider_id, preco_eur) => ({ jogo: 'magic', provider_id, foil: false, dia: '2020-01-01', preco_eur });
  const m = movimentos(
    [item({}), item({ id: 'y' }), item({ provider_id: 'b', preco_mercado_eur: 5 }), item({ provider_id: 'c', preco_mercado_eur: 0.3 })],
    [ref('a', 8), ref('b', 10), ref('c', 0.1)]
  );
  assert.deepEqual(m.subidas.map((x) => x.variacao_pct), [25]);
  assert.deepEqual(m.descidas.map((x) => x.variacao_pct), [-50]);
});

test('validação recusa valores inválidos e ignora campos desconhecidos', () => {
  assert.ok(validarExemplar({ quantidade: 0 }, { parcial: true }).erro);
  assert.ok(validarExemplar({ avaliacao_manual_eur: 'abc' }, { parcial: true }).erro);
  assert.ok(validarExemplar({ categoria: 'bulk' }, { parcial: true }).erro);
  assert.deepEqual(validarExemplar({ id: 1, preco_mercado_eur: 9, categoria: 'sell' }, { parcial: true }).dados, { categoria: 'sell' });
});
