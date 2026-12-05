// Desenha curvas de nivel (mapa topografico) como fundo da pagina.
// Morros = aneis deformados por harmonicos com semente fixa (sempre o mesmo "mapa").

function aleatorio(semente) {
  let s = semente >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export function desenharTopografia(alvo = document.body) {
  const L = 1200, A = 900;
  const rnd = aleatorio(1959);
  const morros = [
    { x: 260, y: 180, r: 330 },
    { x: 930, y: 120, r: 380 },
    { x: 640, y: 640, r: 300 },
  ];
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'topo');
  svg.setAttribute('viewBox', `0 0 ${L} ${A}`);
  svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  svg.setAttribute('aria-hidden', 'true');

  for (const m of morros) {
    const harm = Array.from({ length: 4 }, (_, k) => ({ a: (rnd() * 0.16) / (k + 1), f: k + 2, p: rnd() * Math.PI * 2 }));
    const aneis = 11;
    for (let i = 1; i <= aneis; i++) {
      const raio = (m.r * i) / aneis;
      let d = '';
      const passos = 96;
      for (let j = 0; j <= passos; j++) {
        const t = (j / passos) * Math.PI * 2;
        let deform = 1;
        for (const h of harm) deform += h.a * Math.sin(h.f * t + h.p + i * 0.18);
        const x = m.x + Math.cos(t) * raio * deform * 1.25;
        const y = m.y + Math.sin(t) * raio * deform * 0.82;
        d += (j ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
      }
      const p = document.createElementNS(ns, 'path');
      p.setAttribute('d', d + 'Z');
      if (i % 5 === 0) p.setAttribute('class', 'mestra');
      svg.appendChild(p);
    }
  }
  alvo.prepend(svg);
}

// Simbolo da marca: torre de vigia sobre a serra
export const SIMBOLO = `
<svg viewBox="0 0 40 40" aria-hidden="true">
  <rect x="1" y="1" width="38" height="38" rx="9" fill="var(--brasa)"/>
  <path d="M4 33 L13 21 L18 26 L25 15 L36 33 Z" fill="#160b04" opacity=".9"/>
  <path d="M25 6 L21 10 H29 Z M22 10 V14 H28 V10 M23 14 L21.5 22 M27 14 L28.5 22 M22.3 18 H27.7"
        fill="none" stroke="#160b04" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>
</svg>`;
