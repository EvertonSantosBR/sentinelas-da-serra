// Niveis de risco de incendio para a interface: rotulo, icone (identidade
// sem depender de cor), conselho e cor (variavel CSS validada para daltonismo).
// Limites iguais aos do banco (supabase/schema.sql) e do backend.

export const NIVEIS = [
  { id: 'baixo',      rotulo: 'Baixo',      icone: '▽', indiceMin: 4.0,  conselho: 'Condições úmidas. Risco de ignição pequeno.' },
  { id: 'moderado',   rotulo: 'Moderado',   icone: '◇', indiceMin: 3.0,  conselho: 'A vegetação começa a secar. Evite queimadas.' },
  { id: 'alto',       rotulo: 'Alto',       icone: '△', indiceMin: 2.5,  conselho: 'O fogo se espalha com facilidade. Nada de fogueiras.' },
  { id: 'muito_alto', rotulo: 'Muito alto', icone: '▲', indiceMin: 2.0,  conselho: 'Ar seco e quente. Vigilância redobrada na serra.' },
  { id: 'critico',    rotulo: 'Crítico',    icone: '✸', indiceMin: null, conselho: 'Condição extrema. Qualquer faísca pode virar incêndio.' },
];

export const nivelPorId = id => NIVEIS.find(n => n.id === id) || null;
export const corDoNivel = id => `var(--r-${id})`;

export function faixaDoNivel(i) {
  const n = NIVEIS[i];
  const acima = NIVEIS[i - 1];
  if (!acima) return `≥ ${n.indiceMin.toFixed(1).replace('.', ',')}`;
  if (n.indiceMin == null) return `< ${acima.indiceMin.toFixed(1).replace('.', ',')}`;
  return `${n.indiceMin.toFixed(1).replace('.', ',')}–${acima.indiceMin.toFixed(1).replace('.', ',')}`;
}

// Converte o indice (6 .. 0,5) na posicao 0..1 do mostrador (0 = baixo, 1 = critico),
// com setores iguais por nivel.
export function posicaoMostrador(i) {
  if (i == null) return 0;
  const faixas = [[6, 4], [4, 3], [3, 2.5], [2.5, 2], [2, 0.5]];
  for (let k = 0; k < faixas.length; k++) {
    const [alto, baixo] = faixas[k];
    if (i >= baixo || k === faixas.length - 1) {
      const local = Math.min(1, Math.max(0, (alto - i) / (alto - baixo)));
      return (k + local) / faixas.length;
    }
  }
  return 1;
}
