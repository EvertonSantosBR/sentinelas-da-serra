import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarModeloArquivo } from './ArchiveModel.js';

const dia = {
  dia: '2026-12-03', leituras: 276, horasComDados: 22,
  temperatura: { min: 13, max: 31 }, umidade: { min: 38 },
  indice: { min: 1.5, minEm: '2026-12-03T17:07:00Z' },
  nivelPredominante: 'baixo', nivelPior: 'critico',
  horasPorNivel: { baixo: 13, moderado: 2, critico: 7 },
  arquivos: { pdf: 'https://github.com/x/blob/arquivo/a.pdf', xlsx: 'https://github.com/x/raw/arquivo/a.xlsx' },
};

test('dia fechado vira linha com nivel, barra de 24 h e arquivos', () => {
  const m = criarModeloArquivo({ dias: [dia] });
  assert.equal(m.estado, 'pronto');
  const d = m.dias[0];
  assert.equal(d.predominante.rotulo, 'Baixo');
  assert.equal(d.predominante.cor, 'var(--r-baixo)');
  assert.deepEqual(d.segmentos.map(s => s.id), ['baixo', 'moderado', 'critico']);
  assert.equal(d.segmentos[0].largura, `${(13 / 24) * 100}%`);
  assert.equal(d.semLeitura.dica, 'sem leitura: 2 h');
  assert.equal(d.pior, 'crítico às 14:07');
  assert.equal(d.temperatura, '13,0 a 31,0 °C');
  assert.match(d.descricaoBarra, /Baixo: 13 h, Moderado: 2 h, Crítico: 7 h, sem leitura: 2 h/);
});

test('sem dias fechados o estado e vazio', () => {
  assert.equal(criarModeloArquivo({ dias: [] }).estado, 'vazio');
});
