// Escala de risco de incendio (Indice de Angstrom): I = U/20 + (27 - T)/10.
// Quanto MENOR o indice, MAIOR o risco. Mesmos limites de supabase/schema.sql.

export const NIVEIS = [
  { id: 'baixo',      rotulo: 'Baixo',      min: 4.0 },
  { id: 'moderado',   rotulo: 'Moderado',   min: 3.0 },
  { id: 'alto',       rotulo: 'Alto',       min: 2.5 },
  { id: 'muito_alto', rotulo: 'Muito alto', min: 2.0 },
  { id: 'critico',    rotulo: 'Crítico',    min: -Infinity },
];

export function indiceAngstrom(t, u) {
  if (t == null || u == null) return null;
  return Math.round((u / 20 + (27 - t) / 10) * 100) / 100;
}

export function nivelDoIndice(indice) {
  if (indice == null || Number.isNaN(indice)) return null;
  return NIVEIS.find(n => indice >= n.min).id;
}

// faixas para a legenda do cliente, sem -Infinity (nao vira JSON)
export function faixasDeRisco() {
  return NIVEIS.map((n, i) => ({
    id: n.id,
    rotulo: n.rotulo,
    indiceMin: Number.isFinite(n.min) ? n.min : null,
    indiceMax: i === 0 ? null : NIVEIS[i - 1].min,
  }));
}
