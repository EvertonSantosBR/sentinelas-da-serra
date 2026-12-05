// Calculos de risco e conforto termico - mesmos limites de supabase/schema.sql

export const NIVEIS = [
  { id: 'baixo',      rotulo: 'Baixo',      min: 4.0,  icone: '▽', conselho: 'Condições úmidas. Risco de ignição pequeno.' },
  { id: 'moderado',   rotulo: 'Moderado',   min: 3.0,  icone: '◇', conselho: 'Vegetação começa a secar. Evite queimadas.' },
  { id: 'alto',       rotulo: 'Alto',       min: 2.5,  icone: '△', conselho: 'Fogo se espalha com facilidade. Nada de fogueiras.' },
  { id: 'muito_alto', rotulo: 'Muito alto', min: 2.0,  icone: '▲', conselho: 'Ar seco e quente. Vigilância redobrada na serra.' },
  { id: 'critico',    rotulo: 'Crítico',    min: -Infinity, icone: '✸', conselho: 'Condição extrema. Qualquer faísca pode virar incêndio.' },
];

// Indice de Angstrom: I = U/20 + (27 - T)/10. Quanto menor, maior o risco.
export function indiceAngstrom(t, u) {
  if (t == null || u == null) return null;
  return Math.round(((u / 20) + ((27 - t) / 10)) * 100) / 100;
}

export function nivel(t, u) {
  const i = indiceAngstrom(t, u);
  if (i == null) return null;
  return NIVEIS.find(n => i >= n.min);
}

export function nivelPorId(id) {
  return NIVEIS.find(n => n.id === id) || null;
}

// Converte o indice (5.5 .. 1.0) numa posicao 0..1 do mostrador (0 = baixo, 1 = critico)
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

// Ponto de orvalho (Magnus)
export function pontoOrvalho(t, u) {
  if (t == null || !u) return null;
  const a = 17.62, b = 243.12;
  const g = Math.log(u / 100) + (a * t) / (b + t);
  return (b * g) / (a - g);
}

// Sensacao termica (indice de calor de Rothfusz; abaixo de 27 C devolve a propria temperatura)
export function sensacaoTermica(t, u) {
  if (t == null || u == null) return null;
  if (t < 27) return t;
  const f = t * 9 / 5 + 32;
  const hi = -42.379 + 2.04901523 * f + 10.14333127 * u - 0.22475541 * f * u
    - 6.83783e-3 * f * f - 5.481717e-2 * u * u + 1.22874e-3 * f * f * u
    + 8.5282e-4 * f * u * u - 1.99e-6 * f * f * u * u;
  return (hi - 32) * 5 / 9;
}

// Regra 30-30-30 (temperatura > 30 C, umidade < 30 %, vento > 30 km/h). Sem anemometro, avalia 2 de 3.
export function regra303030(t, u) {
  return { temperatura: t != null && t > 30, umidade: u != null && u < 30 };
}
