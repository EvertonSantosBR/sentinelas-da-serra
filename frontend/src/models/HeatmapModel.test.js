import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarModeloMapa, escalaSequencial, classeDoValor } from './HeatmapModel.js';

const celula = (dia, hora, leituras, t, u, i, nivel) => ({
  dia, hora, leituras, cobertura: Math.min(1, leituras / 12),
  temperatura: { media: t, min: t - 0.5, max: t + 0.5 },
  umidade: { media: u, min: u - 2, max: u + 2 },
  indice: { media: i, min: i - 0.1, max: i + 0.1 },
  nivel, nivelPico: nivel,
});

const resposta = (celulas, suficiente = false) => ({
  fuso: 'America/Sao_Paulo',
  dias: ['2026-12-03', '2026-12-04', '2026-12-05'],
  celulas,
  escalas: {
    temperatura: celulas.length ? { min: Math.min(...celulas.map(c => c.temperatura.media)), max: Math.max(...celulas.map(c => c.temperatura.media)) } : null,
    umidade: celulas.length ? { min: Math.min(...celulas.map(c => c.umidade.media)), max: Math.max(...celulas.map(c => c.umidade.media)) } : null,
    indice: null,
  },
  cobertura: {
    horasComDados: celulas.length, horasDecorridas: 64, horasDesdePrimeira: celulas.length ? 2 : 0,
    leituras: celulas.reduce((s, c) => s + c.leituras, 0),
    primeiraHora: celulas[0] ? { dia: celulas[0].dia, hora: celulas[0].hora } : null,
  },
  suficiencia: { suficiente, minimoHoras: 24, faltam: 24 - celulas.length },
});

const agora = new Date('2026-12-05T18:40:00Z'); // 15:40 em Sao Paulo

test('escala sequencial cobre os dados com limites redondos', () => {
  const e = escalaSequencial(18.3, 31.7, { n: 6, passoMin: 0.5 });
  assert.equal(e.classes.length, 6);
  assert.ok(e.classes[0].de <= 18.3 && e.classes.at(-1).ate >= 31.7);
  assert.equal(classeDoValor(18.3, e), 0);
  assert.equal(classeDoValor(31.7, e), 5);
});

test('valor unico fica no meio da escala', () => {
  const e = escalaSequencial(30.57, 30.57, { n: 6, passoMin: 0.5 });
  assert.equal(classeDoValor(30.57, e), 2);
});

test('grade: dia mais recente no topo, horas futuras e vazias distintas', () => {
  const m = criarModeloMapa(resposta([celula('2026-12-05', 15, 9, 30.6, 71.7, 3.23, 'moderado')]), { metrica: 'risco', agora });
  assert.equal(m.estado, 'insuficiente');
  assert.equal(m.linhas[0].dia, '2026-12-05');
  assert.equal(m.linhas[0].ehHoje, true);
  const hoje = m.linhas[0].celulas;
  assert.equal(hoje[15].tipo, 'dado');
  assert.equal(hoje[15].cor, 'var(--r-moderado)');
  assert.equal(hoje[14].tipo, 'vazio');
  assert.equal(hoje[16].tipo, 'futuro');
  assert.equal(m.linhas[2].celulas[23].tipo, 'vazio');
  assert.match(hoje[15].dica.principal, /moderado/);
  assert.equal(m.legenda.length, 5);
  assert.equal(m.destaque.rotulo, 'Hora de maior risco');
});

test('metrica temperatura usa rampa sequencial e legenda numerica', () => {
  const cs = [celula('2026-12-04', 3, 12, 16, 95, 5.1, 'baixo'), celula('2026-12-04', 14, 12, 29, 40, 2.1, 'muito_alto')];
  const m = criarModeloMapa(resposta(cs, true), { metrica: 'temperatura', agora });
  assert.equal(m.estado, 'pronto');
  const ontem = m.linhas[1].celulas;
  assert.equal(ontem[3].cor, 'var(--seq-temp-1)');
  assert.equal(ontem[14].cor, 'var(--seq-temp-6)');
  assert.equal(m.legenda.length, 6);
  assert.equal(m.destaque.rotulo, 'Hora mais quente');
});

test('sem celulas o estado e vazio e hora com poucas leituras e marcada', () => {
  assert.equal(criarModeloMapa(resposta([]), { agora }).estado, 'vazio');
  const m = criarModeloMapa(resposta([celula('2026-12-05', 10, 3, 25, 60, 4, 'baixo')]), { agora });
  assert.equal(m.linhas[0].celulas[10].incompleta, true);
  assert.equal(m.temIncompletas, true);
});
