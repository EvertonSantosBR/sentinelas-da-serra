import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { HttpError } from '../src/middleware/errors.js';

const MAC = 'B8:BB:11:5A:45:4C';
const agora = new Date('2026-12-05T18:40:00Z');
const chamadas = [];

// model falso: mesma interface do DeviceTelemetryModel, sem rede
const model = {
  async listarDispositivos() {
    return [{
      deviceId: MAC, nome: 'Sentinela 454C', localidade: null, latitude: null, longitude: null,
      vistoEm: '2026-12-05T18:35:28Z',
      ultimaLeitura: { registradoEm: '2026-12-05T18:35:28Z', temperatura: 30.4, umidade: 72, indice: 3.26, nivel: 'moderado' },
    }];
  },
  async buscarDispositivo(id) { return (await this.listarDispositivos()).find(d => d.deviceId === id) || null; },
  async agregacaoHoraria(id, dias) {
    chamadas.push(['agregacaoHoraria', id, dias]);
    return [{ dia: '2026-12-05', hora: 15, leituras: 8,
      temperatura: { media: 30.6, min: 30.2, max: 31.3 }, umidade: { media: 71.83, min: 69.6, max: 74.6 },
      indice: { media: 3.23, min: 3.05, max: 3.32 } }];
  },
  async leiturasRecentes() {
    return [
      { registradoEm: '2026-12-05T17:35:00Z', temperatura: 29.8, umidade: 74, rssi: -70 },
      { registradoEm: '2026-12-05T18:35:28Z', temperatura: 30.4, umidade: 72, rssi: -69 },
    ];
  },
  async horasArquivadas(id, desde) {
    chamadas.push(['horasArquivadas', id, desde.toISOString()]);
    return [];
  },
  async diasFechados(id, limite) {
    chamadas.push(['diasFechados', id, limite]);
    return [{ dia: '2026-12-04', leituras: 280, horasComDados: 24, temperatura: { min: 14, max: 31 }, umidade: { min: 38 },
      indice: { min: 1.5, minEm: '2026-12-04T17:07:00Z' }, nivelPredominante: 'baixo', nivelPior: 'critico',
      horasPorNivel: { baixo: 13, critico: 5 }, arquivos: { pdf: 'https://x/a.pdf', xlsx: 'https://x/a.xlsx' } }];
  },
  async eventosRecentes() { return [{ registradoEm: '2026-12-05T17:30:00Z', tipo: 'ativacao', ssid: 'rede' }]; },
  async registrarLeitura(e) {
    chamadas.push(['registrarLeitura', e]);
    if (e.chave !== 'a'.repeat(48)) throw new HttpError(401, 'chave_invalida', 'Chave do dispositivo inválida.');
    return { ok: true, tipo: 'leitura', risco: 'moderado' };
  },
};

let base, servidor;
before(async () => {
  const app = createApp({ model, origens: ['http://localhost:5173'], relogio: () => agora });
  await new Promise(r => { servidor = app.listen(0, r); });
  base = `http://127.0.0.1:${servidor.address().port}/api`;
});
after(() => servidor.close());

const post = (corpo) => fetch(`${base}/telemetry`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo),
});

test('GET /api/heatmap devolve grade com dispositivo, dias e celulas', async () => {
  const r = await fetch(`${base}/heatmap?device=${MAC.toLowerCase()}&dias=7`);
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.dispositivo.nome, 'Sentinela 454C');
  assert.equal(j.dias.length, 7);
  assert.equal(j.celulas[0].nivel, 'moderado');
  assert.equal(j.faixasRisco.length, 5);
  assert.deepEqual(chamadas.at(-1), ['agregacaoHoraria', MAC, 7]);
});

test('GET /api/heatmap valida device e dias', async () => {
  assert.equal((await fetch(`${base}/heatmap`)).status, 400);
  assert.equal((await fetch(`${base}/heatmap?device=${MAC}&dias=90`)).status, 400);
  const r = await fetch(`${base}/heatmap?device=00:00:00:00:00:00`);
  assert.equal(r.status, 404);
  assert.equal((await r.json()).erro.codigo, 'dispositivo_inexistente');
});

test('GET /api/devices/:id/summary calcula extremos, tendencia e status', async () => {
  const j = await (await fetch(`${base}/devices/${MAC}/summary`)).json();
  assert.equal(j.dispositivo.online, true);
  assert.equal(j.atual.tendencia.temperatura, 0.6);
  assert.equal(j.ultimas24h.temperatura.max, 30.4);
  assert.equal(j.ultimas24h.umidade.min, 72);
  assert.equal(j.ultimas24h.risco.piorNivel, 'moderado');
  assert.equal(j.eventos[0].tipo, 'ativacao');
  assert.ok(chamadas.some(c => c[0] === 'horasArquivadas' && c[2] === '2026-12-04T18:40:00.000Z'));
});

test('GET /api/devices/:id/days lista dias fechados e valida limite', async () => {
  const r = await fetch(`${base}/devices/${MAC}/days?limite=7`);
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.dias[0].nivelPredominante, 'baixo');
  assert.equal(j.dias[0].arquivos.pdf, 'https://x/a.pdf');
  assert.deepEqual(chamadas.at(-1), ['diasFechados', MAC, 7]);
  assert.equal((await fetch(`${base}/devices/${MAC}/days?limite=0`)).status, 400);
  assert.equal((await fetch(`${base}/devices/00:00:00:00:00:00/days`)).status, 404);
});

test('POST /api/telemetry aceita leitura valida e sinais especiais', async () => {
  const ok = await post({ device_id: MAC, chave: 'a'.repeat(48), temperatura: 25.1, umidade: 60, rssi: -60, ssid: 'rede' });
  assert.equal(ok.status, 201);
  const sinal = await post({ device_id: MAC, chave: 'a'.repeat(48), temperatura: 555.555, umidade: 555.555 });
  assert.equal(sinal.status, 201);
});

test('POST /api/telemetry rejeita chave errada, faixa e JSON ruim', async () => {
  assert.equal((await post({ device_id: MAC, chave: 'b'.repeat(48), temperatura: 25, umidade: 60 })).status, 401);
  assert.equal((await post({ device_id: MAC, chave: 'a'.repeat(48), temperatura: 120, umidade: 60 })).status, 422);
  assert.equal((await post({ device_id: 'xx', chave: 'a'.repeat(48), temperatura: 20, umidade: 60 })).status, 400);
  const ruim = await fetch(`${base}/telemetry`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{oops' });
  assert.equal(ruim.status, 400);
  assert.equal((await ruim.json()).erro.codigo, 'json_invalido');
});

test('CORS libera so as origens configuradas e rota desconhecida da 404', async () => {
  const sim = await fetch(`${base}/health`, { headers: { Origin: 'http://localhost:5173' } });
  assert.equal(sim.headers.get('access-control-allow-origin'), 'http://localhost:5173');
  const nao = await fetch(`${base}/health`, { headers: { Origin: 'https://malicioso.example' } });
  assert.equal(nao.headers.get('access-control-allow-origin'), null);
  assert.equal((await fetch(`${base}/nada`)).status, 404);
});
