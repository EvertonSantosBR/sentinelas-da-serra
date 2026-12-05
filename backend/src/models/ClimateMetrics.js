// Grandezas derivadas de temperatura (C) e umidade relativa (%).

// Ponto de orvalho (formula de Magnus)
export function pontoOrvalho(t, u) {
  if (t == null || !u) return null;
  const a = 17.62, b = 243.12;
  const g = Math.log(u / 100) + (a * t) / (b + t);
  return arred((b * g) / (a - g), 1);
}

// Sensacao termica pelo indice de calor de Rothfusz (abaixo de 27 C devolve t)
export function sensacaoTermica(t, u) {
  if (t == null || u == null) return null;
  if (t < 27) return t;
  const f = (t * 9) / 5 + 32;
  const hi = -42.379 + 2.04901523 * f + 10.14333127 * u - 0.22475541 * f * u
    - 6.83783e-3 * f * f - 5.481717e-2 * u * u + 1.22874e-3 * f * f * u
    + 8.5282e-4 * f * u * u - 1.99e-6 * f * f * u * u;
  return arred(((hi - 32) * 5) / 9, 1);
}

// Variacao por hora entre a leitura mais recente e a de ~60 min antes
export function tendenciaPorHora(serie, campo) {
  if (serie.length < 2) return null;
  const ult = serie.at(-1);
  const tUlt = Date.parse(ult.registradoEm);
  let ref = null;
  for (const p of serie) {
    const dt = tUlt - Date.parse(p.registradoEm);
    if (dt >= 45 * 60e3 && dt <= 90 * 60e3) { ref = p; break; }
  }
  if (!ref) return null;
  const horas = (tUlt - Date.parse(ref.registradoEm)) / 3600e3;
  return arred((ult[campo] - ref[campo]) / horas, 1);
}

export function arred(v, casas) {
  const f = 10 ** casas;
  return Math.round(v * f) / f;
}
