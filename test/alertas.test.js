import test from 'node:test';
import assert from 'node:assert/strict';
import { condicoes, planear } from '../lib/alertas.js';
import { avaliar, validarExemplar } from '../lib/portefolio.js';

const item = (extra) => ({
  ...avaliar({
    id: 'x', estado: 'NM', quantidade: 1, categoria: 'watch', preco_mercado_eur: 7.38, avaliacao_manual_eur: null,
    valor_inicial_eur: 7, preco_mercado_em: '2026-12-31T05:17:00Z', preco_alvo_eur: null, data_revisao: null, ...extra,
  }),
  variacao: extra?.variacao ?? null,
});
const tipos = (i, dia) => Object.keys(condicoes(i, dia));

test('alvo e revisão disparam no próprio valor e no próprio dia', () => {
  assert.deepEqual(tipos(item({ preco_alvo_eur: 7.38 })), ['alvo']);
  assert.deepEqual(tipos(item({ preco_alvo_eur: 7.39 })), []);
  assert.deepEqual(tipos(item({ data_revisao: '2027-06-29' }), '2027-06-28'), []);
  assert.deepEqual(tipos(item({ data_revisao: '2027-06-29' }), '2027-06-29'), ['revisao']);
});

test('desvalorização e revisão de categoria exigem 20% e pelo menos 1 €', () => {
  assert.deepEqual(tipos(item({ valor_inicial_eur: 10 })), ['queda']);
  assert.deepEqual(tipos(item({ valor_inicial_eur: 1, preco_mercado_eur: 0.5 })), []);
  assert.deepEqual(tipos(item({ valor_inicial_eur: 5 })), []);
  assert.deepEqual(tipos(item({ valor_inicial_eur: 5, categoria: 'sell' })), ['categoria']);
});

test('Collection e avaliação manual ignoram o mercado', () => {
  const variacao = { pct: -50, eur: -7, desde: '2026-12-30' };
  assert.deepEqual(tipos(item({ valor_inicial_eur: 20, variacao })), ['variacao', 'queda']);
  assert.deepEqual(tipos(item({ valor_inicial_eur: 20, variacao, categoria: 'collection' })), []);
  assert.deepEqual(tipos(item({ valor_inicial_eur: 20, variacao, avaliacao_manual_eur: 3 })), []);
});

test('não repete um alerta ativo e encerra o que deixou de se verificar', () => {
  const alvo = { id: 'a1', exemplar_id: 'x', tipo: 'alvo', dados: {} };
  assert.deepEqual(planear([item({ preco_alvo_eur: 7 })], [alvo]), { criar: [], encerrar: [] });
  assert.deepEqual(planear([item({ preco_alvo_eur: 9 })], [alvo]), { criar: [], encerrar: ['a1'] });
});

test('uma variação noutro dia é outro alerta; sem variação nova dura uma semana', () => {
  const variacao = { pct: 20, eur: 2, desde: '2026-12-30' };
  const de = (dia) => [{ id: 'v1', exemplar_id: 'x', tipo: 'variacao', dados: { dia } }];
  const plano = (i, dia) => planear([i], de(dia), '2026-12-31', '2026-12-24');
  assert.equal(plano(item({ variacao }), '2026-12-31').criar.length, 0);
  const novo = plano(item({ variacao }), '2026-12-30');
  assert.deepEqual([novo.criar.length, novo.encerrar], [1, ['v1']]);
  assert.deepEqual(plano(item({}), '2026-12-30').encerrar, []);
  assert.deepEqual(plano(item({}), '2026-12-24').encerrar, ['v1']);
});

test('valida preço-alvo e data de revisão, e permite limpá-los', () => {
  const v = (c) => validarExemplar(c, { parcial: true });
  assert.ok(v({ preco_alvo_eur: 0 }).erro);
  assert.ok(v({ data_revisao: '29/06/2027' }).erro);
  assert.deepEqual(v({ preco_alvo_eur: null, data_revisao: '' }).dados, { preco_alvo_eur: null, data_revisao: null });
});
