import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarModeloEstacoes } from './StationsModel.js';

const agora = new Date('2026-12-10T19:00:00Z');
const disp = (deviceId, nome, online, vistoEm, leitura) => ({ deviceId, nome, online, vistoEm, ultimaLeitura: leitura });

test('no ar primeiro e, entre as no ar, o maior risco no topo', () => {
  const m = criarModeloEstacoes([
    disp('AA:AA:AA:AA:AA:01', 'Sentinela 0001', false, '2026-12-09T16:23:00Z',
      { registradoEm: '2026-12-09T16:23:00Z', temperatura: 30.2, umidade: 71.3, indice: 3.25, nivel: 'moderado' }),
    disp('AA:AA:AA:AA:AA:02', 'Sentinela 0002', true, '2026-12-10T18:57:00Z',
      { registradoEm: '2026-12-10T18:57:00Z', temperatura: 24.1, umidade: 80, indice: 4.5, nivel: 'baixo' }),
    disp('AA:AA:AA:AA:AA:03', 'Sentinela 0003', true, '2026-12-10T18:58:00Z',
      { registradoEm: '2026-12-10T18:58:00Z', temperatura: 36.6, umidade: 30, indice: 1.94, nivel: 'critico' }),
  ], 'AA:AA:AA:AA:AA:02', agora);

  assert.deepEqual(m.estacoes.map(e => e.nome), ['Sentinela 0003', 'Sentinela 0002', 'Sentinela 0001']);
  assert.equal(m.resumo, '3 estações · 2 no ar · 1 fora do ar');
  assert.equal(m.estacoes[1].atual, true);
  assert.equal(m.estacoes[0].risco.rotulo, 'Crítico');
  assert.equal(m.estacoes[0].temperatura, '36,6');
  assert.equal(m.estacoes[2].sinal, 'Último sinal há 27 h');
});

test('estacao nova, ainda sem leitura valida', () => {
  const m = criarModeloEstacoes([disp('AA:AA:AA:AA:AA:04', 'Sentinela 0004', true, '2026-12-10T18:59:30Z', null)], null, agora);
  const e = m.estacoes[0];
  assert.equal(e.risco, null);
  assert.equal(e.temperatura, null);
  assert.equal(e.leituraEm, 'ainda sem leitura válida');
  assert.equal(m.resumo, '1 estação cadastrada');
});
