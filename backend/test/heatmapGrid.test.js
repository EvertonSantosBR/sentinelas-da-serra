import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montarMapaDeCalor, diaLocal, horaLocal, somarDias } from '../src/models/HeatmapGrid.js';
import { nivelDoIndice } from '../src/models/RiskScale.js';

const FUSO = 'America/Sao_Paulo';
const linha = (dia, hora, leituras, t, u, i) => ({
  dia, hora, leituras,
  temperatura: { media: t, min: t - 1, max: t + 1 },
  umidade: { media: u, min: u - 2, max: u + 2 },
  indice: { media: i, min: i - 0.2, max: i + 0.2 },
});

test('dia e hora locais respeitam o fuso de Sao Paulo (UTC-3)', () => {
  const d = new Date('2026-12-06T02:30:00Z'); // 23:30 do dia 5 em SP
  assert.equal(diaLocal(d, FUSO), '2026-12-05');
  assert.equal(horaLocal(d, FUSO), 23);
  assert.equal(somarDias('2026-03-01', -1), '2026-02-28');
});

test('grade cobre exatamente N dias terminando hoje e descarta linhas fora', () => {
  const agora = new Date('2026-12-05T18:40:00Z'); // 15:40 local
  const mapa = montarMapaDeCalor(
    [linha('2026-11-01', 3, 12, 20, 80, 5), linha('2026-12-05', 15, 8, 30.6, 71.8, 3.23)],
    { dias: 7, agora, fuso: FUSO, leiturasPorHora: 12 },
  );
  assert.deepEqual(mapa.dias, ['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']);
  assert.equal(mapa.celulas.length, 1);
  const c = mapa.celulas[0];
  assert.equal(c.cobertura, 0.67);
  assert.equal(c.nivel, 'moderado');
  assert.equal(mapa.cobertura.horasDecorridas, 6 * 24 + 16);
  assert.equal(mapa.cobertura.horasDesdePrimeira, 1);
  assert.equal(mapa.cobertura.leituras, 8);
  assert.equal(mapa.suficiencia.suficiente, false);
  assert.equal(mapa.suficiencia.faltam, 23);
});

test('com 24 horas de dados a grade e suficiente e as escalas usam as medias', () => {
  const agora = new Date('2026-12-05T18:40:00Z');
  const linhas = Array.from({ length: 24 }, (_, h) => linha('2026-12-04', h, 12, 20 + h / 2, 90 - h, 4 - h / 10));
  const mapa = montarMapaDeCalor(linhas, { dias: 2, agora, fuso: FUSO, leiturasPorHora: 12 });
  assert.equal(mapa.suficiencia.suficiente, true);
  assert.deepEqual(mapa.escalas.temperatura, { min: 20, max: 31.5 });
  assert.deepEqual(mapa.escalas.umidade, { min: 67, max: 90 });
});

test('grade vazia nao quebra', () => {
  const mapa = montarMapaDeCalor([], { dias: 3, agora: new Date(), fuso: FUSO, leiturasPorHora: 12 });
  assert.equal(mapa.celulas.length, 0);
  assert.equal(mapa.escalas.temperatura, null);
  assert.equal(mapa.cobertura.primeiraHora, null);
});

test('limites dos niveis de risco', () => {
  assert.equal(nivelDoIndice(4.0), 'baixo');
  assert.equal(nivelDoIndice(3.99), 'moderado');
  assert.equal(nivelDoIndice(2.5), 'alto');
  assert.equal(nivelDoIndice(2.0), 'muito_alto');
  assert.equal(nivelDoIndice(1.99), 'critico');
  assert.equal(nivelDoIndice(null), null);
});
