import { test } from 'node:test';
import assert from 'node:assert/strict';
import { potenciaMedia, horasNoAr, energiaWh, reais, criarModeloEnergia, PERFIL_ESTACAO } from './EnergyModel.js';

test('potencia media soma componentes e a perda da fonte', () => {
  const p = potenciaMedia(PERFIL_ESTACAO);
  assert.ok(Math.abs(p.placaW - 5 * 87.3 / 1000) < 1e-9);
  assert.ok(Math.abs(p.tomadaW - p.placaW / 0.75) < 1e-9);
  const soma = p.partes.reduce((s, x) => s + x.fracao, 0);
  assert.ok(Math.abs(soma - 1) < 1e-9);
});

test('horas no ar vem das leituras e nao passa do periodo', () => {
  assert.equal(horasNoAr(288), 24);
  assert.equal(horasNoAr(144), 12);
  assert.equal(horasNoAr(400), 24);
  assert.equal(horasNoAr(null), 0);
});

test('valor medido tem prioridade sobre a estimativa', () => {
  assert.deepEqual(energiaWh({ horas: 24, potenciaW: 1, medidoWh: 9 }), { wh: 9, fonte: 'medido' });
  assert.deepEqual(energiaWh({ horas: 24, potenciaW: 1 }), { wh: 24, fonte: 'estimativa' });
});

test('valores muito pequenos em reais nao viram zero', () => {
  assert.equal(reais(0.004), '< R$ 0,01');
  assert.match(reais(1.5), /R\$\s?1,50/);
});

test('modelo usa dias fechados para a projecao e marca fonte mista', () => {
  const m = criarModeloEnergia({
    dias: [{ dia: '2026-12-07', leituras: 288, energiaWh: 10 }, { dia: '2026-12-06', leituras: 144 }],
    leituras24h: 288,
    tarifa: 1,
  });
  assert.equal(m.fonte, 'misto');
  assert.equal(m.dias[0].chave, '2026-12-06'); // mais antigo primeiro
  assert.equal(m.dias[1].fonte, 'medido');
  assert.equal(m.ultimas24h.disponibilidade, 1);
  assert.ok(m.mes.custo.startsWith('R$') || m.mes.custo.startsWith('< R$'));
});

test('sem dias fechados projeta a estacao ligada o dia todo', () => {
  const m = criarModeloEnergia({ dias: [], leituras24h: null, tarifa: NaN });
  assert.equal(m.fonte, 'estimativa');
  assert.equal(m.ultimas24h, null);
  assert.equal(m.tarifa, 0.85);
  assert.equal(m.dias.length, 0);
});
