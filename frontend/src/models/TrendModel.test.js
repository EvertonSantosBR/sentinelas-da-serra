import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarModeloTendencia, escalaY } from './TrendModel.js';

const celula = (dia, hora, t, u, i, nivel, leituras = 12) => ({
  dia, hora, leituras,
  temperatura: { media: t }, umidade: { media: u }, indice: { media: i }, nivel,
});

// 08/12/2026 12:30 em Brasilia (UTC-3)
const agora = new Date('2026-12-08T15:30:00Z');

test('escala do eixo y comeca no zero e fecha em numero redondo', () => {
  assert.deepEqual(escalaY(37.9 * 1.08), { topo: 50, ticks: [0, 10, 20, 30, 40, 50] });
  assert.deepEqual(escalaY(4.4), { topo: 5, ticks: [0, 1, 2, 3, 4, 5] });
  assert.deepEqual(escalaY(100), { topo: 100, ticks: [0, 25, 50, 75, 100] });
});

test('24 barras terminando na hora atual, com buracos sem leitura', () => {
  const mapa = {
    fuso: 'America/Sao_Paulo',
    celulas: [
      celula('2026-12-08', 12, 36.7, 57, 1.89, 'critico', 6),
      celula('2026-12-08', 10, 34.0, 62, 2.4, 'muito_alto'),
      celula('2026-12-07', 13, 30.0, 70, 3.3, 'moderado'),
    ],
  };
  const m = criarModeloTendencia(mapa, { metrica: 'temperatura', agora });
  assert.equal(m.estado, 'pronto');
  assert.equal(m.barras.length, 24);
  assert.equal(m.barras[0].chave, '2026-12-07|13');
  assert.equal(m.barras[23].chave, '2026-12-08|12');
  assert.ok(m.barras[23].atual);
  assert.equal(m.barras[22].valor, null); // 11h sem leitura
  assert.equal(m.horasComDado, 3);
  assert.equal(m.maior.valor, '36,7 °C');
  assert.equal(m.menor.valor, '30,0 °C');
  assert.match(m.barras[23].dica.rodape, /6 de 12 leituras \(hora em andamento\)/);
  assert.deepEqual(m.legenda.map(l => l.id), ['moderado', 'muito_alto', 'critico']);
});

test('umidade usa eixo fixo de 0 a 100 %', () => {
  const mapa = { celulas: [celula('2026-12-08', 12, 36.7, 57, 1.89, 'critico')] };
  const m = criarModeloTendencia(mapa, { metrica: 'umidade', agora });
  assert.equal(m.ticks.at(-1).valor, 100);
  assert.equal(m.barras[23].altura, 0.57);
});

test('sem nenhuma hora com dado o grafico fica vazio', () => {
  const m = criarModeloTendencia({ celulas: [] }, { agora });
  assert.equal(m.estado, 'vazio');
});
