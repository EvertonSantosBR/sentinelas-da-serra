// Curvas de nivel ao fundo (mapa topografico). Semente fixa: o "mapa" e
// sempre o mesmo, como uma carta da serra, e nao muda a cada visita.
import { memo, useMemo } from 'react';

function aleatorio(semente) {
  let s = semente >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function gerarCurvas() {
  const rnd = aleatorio(1959);
  const morros = [{ x: 260, y: 180, r: 330 }, { x: 930, y: 120, r: 380 }, { x: 640, y: 640, r: 300 }];
  const curvas = [];
  for (const m of morros) {
    const harm = Array.from({ length: 4 }, (_, k) => ({ a: (rnd() * 0.16) / (k + 1), f: k + 2, p: rnd() * Math.PI * 2 }));
    for (let i = 1; i <= 11; i++) {
      const raio = (m.r * i) / 11;
      let d = '';
      for (let j = 0; j <= 96; j++) {
        const t = (j / 96) * Math.PI * 2;
        let deform = 1;
        for (const h of harm) deform += h.a * Math.sin(h.f * t + h.p + i * 0.18);
        d += `${j ? 'L' : 'M'}${(m.x + Math.cos(t) * raio * deform * 1.25).toFixed(1)} ${(m.y + Math.sin(t) * raio * deform * 0.82).toFixed(1)}`;
      }
      curvas.push({ d: `${d}Z`, mestra: i % 5 === 0 });
    }
  }
  return curvas;
}

export const TopographyBackdrop = memo(function TopographyBackdrop() {
  const curvas = useMemo(gerarCurvas, []);
  return (
    <svg className="topo" viewBox="0 0 1200 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {curvas.map((c, i) => <path key={i} d={c.d} className={c.mestra ? 'mestra' : undefined} />)}
    </svg>
  );
});
