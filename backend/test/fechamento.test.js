import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resumir24h } from '../src/controllers/DeviceController.js';
import { montarRelatorio, minutoDoDia } from '../src/reports/relatorioDiario.js';
import { caminhosDoArquivo } from '../src/jobs/fecharDia.js';

const hora = (inicio, leituras, tmin, tmax, umin, umax, imin) => ({
  inicio, leituras, temperatura: { min: tmin, max: tmax }, umidade: { min: umin, max: umax }, indice: { min: imin },
});

test('resumo 24 h junta leituras de 5 min com horas ja fechadas', () => {
  const serie = [
    { registradoEm: '2026-12-05T03:05:00Z', temperatura: 18, umidade: 80, rssi: -60 },
    { registradoEm: '2026-12-05T03:10:00Z', temperatura: 19, umidade: 78, rssi: -60 },
  ];
  const horas = [
    hora('2026-12-04T17:00:00.000Z', 12, 30, 33.5, 25, 31, 1.1), // 14h local de ontem: pico de calor
    hora('2026-12-04T22:00:00.000Z', 12, 22, 24, 50, 60, 3.3),
  ];
  const r = resumir24h(serie, horas);
  assert.equal(r.leituras, 26);
  assert.equal(r.leiturasArquivadas, 24);
  assert.equal(r.desde, '2026-12-04T17:00:00.000Z');
  assert.equal(r.temperatura.max, 33.5);
  assert.equal(r.temperatura.maxPorHora, true);
  assert.equal(r.temperatura.min, 18);
  assert.equal(r.temperatura.minPorHora, false);
  assert.equal(r.umidade.min, 25);
  assert.equal(r.risco.piorIndice, 1.1);
  assert.equal(r.risco.piorNivel, 'critico');
  assert.equal(r.risco.piorEm, '2026-12-04T17:00:00.000Z');
});

test('hora fechada que ainda tem leituras de 5 min nao conta duas vezes', () => {
  const serie = [{ registradoEm: '2026-12-05T02:55:00Z', temperatura: 20, umidade: 70, rssi: -60 }];
  const horas = [hora('2026-12-05T02:00:00.000Z', 12, 19, 21, 68, 72, 4)];
  const r = resumir24h(serie, horas);
  assert.equal(r.leituras, 1);
  assert.equal(r.temperatura.max, 20);
});

test('sem nenhum dado o resumo vem vazio', () => {
  assert.deepEqual(resumir24h([], []), { leituras: 0, cobertura: 0, temperatura: null, umidade: null, risco: null });
});

test('relatorio do dia usa hora local e conta horas por nivel', () => {
  assert.equal(minutoDoDia('2026-12-03T03:02:00Z'), 2); // 00:02 em Brasilia
  const resumo = {
    deviceId: 'B8:BB:11:5A:45:4C', dia: '2026-12-03', leituras: 2, horasComDados: 1,
    temperatura: { media: 20, min: 19, max: 21, minEm: '2026-12-03T03:02:00Z', maxEm: '2026-12-03T03:07:00Z' },
    umidade: { media: 70, min: 69, max: 71, minEm: '2026-12-03T03:07:00Z' },
    indice: { media: 4.1, min: 4, minEm: '2026-12-03T03:07:00Z' },
    nivelPredominante: 'baixo', nivelPior: 'baixo', horasPorNivel: { baixo: 1 },
    eventos: [{ registradoEm: '2026-12-03T11:15:00Z', tipo: 'watchdog' }],
  };
  const rel = montarRelatorio({
    resumo,
    horas: [{ hora: 0, leituras: 2, temperatura: { media: 20 }, umidade: { media: 70 }, indice: { media: 4.1 } }],
    leituras: [
      { registradoEm: '2026-12-03T03:02:00Z', temperatura: 19, umidade: 71, rssi: -60 },
      { registradoEm: '2026-12-03T03:07:00Z', temperatura: 21, umidade: 69, rssi: -60 },
    ],
    dispositivo: { nome: 'Sentinela 454C', localidade: null },
  });
  assert.equal(rel.predominante.rotulo, 'Baixo');
  assert.equal(rel.horasPorNivel.find(n => n.id === 'baixo').horas, 1);
  assert.equal(rel.porHora[0].nivel, 'baixo');
  assert.equal(rel.porHora[5].nivel, null);
  assert.equal(rel.eventos[0].quando, '08:15');
  assert.equal(rel.serie[1].minuto, 7);
});

test('caminhos do arquivo separam por aparelho e ano', () => {
  const c = caminhosDoArquivo('B8:BB:11:5A:45:4C', '2026-12-03');
  assert.equal(c.pdf, 'relatorios/B8BB115A454C/2026/2026-12-03.pdf');
  assert.match(c.urlPdf, /\/blob\/arquivo\/relatorios\/B8BB115A454C\/2026\/2026-12-03\.pdf$/);
  assert.match(c.urlXlsx, /\/raw\/arquivo\/.*\.xlsx$/);
});
