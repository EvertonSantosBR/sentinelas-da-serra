// Medidor segmentado: um arco de tracos arredondados, divididos em 5 faixas
// iguais (uma por nivel). Os tracos ate a posicao atual ganham a cor do
// nivel de cada faixa; o resto fica no trilho neutro. O nome do nivel e o
// indice vao em texto logo abaixo (a cor nunca e a unica pista).
import { NIVEIS, corDoNivel } from '../../models/RiskModel.js';

const CX = 120, CY = 118, R1 = 80, R2 = 102, N = 30;

export function RiskDial({ posicao = 0, rotulo }) {
  const p = Math.min(1, Math.max(0, posicao));
  const angP = Math.PI - p * Math.PI;
  return (
    <svg className="medidor" viewBox="0 0 240 132" role="img" aria-label={rotulo}>
      {Array.from({ length: N }, (_, k) => {
        const pos = (k + 0.5) / N;
        const ang = Math.PI - pos * Math.PI;
        const nivel = NIVEIS[Math.min(NIVEIS.length - 1, Math.floor(pos * NIVEIS.length))];
        const cheio = pos <= p + 0.5 / N;
        const [c, s] = [Math.cos(ang), Math.sin(ang)];
        return (
          <line
            key={k}
            x1={CX + c * R1} y1={CY - s * R1} x2={CX + c * R2} y2={CY - s * R2}
            stroke={cheio ? corDoNivel(nivel.id) : 'var(--trilho)'}
            strokeWidth="7" strokeLinecap="round"
            className={cheio ? 'traco cheio' : 'traco'}
            style={{ '--atraso': `${k * 18}ms` }}
          />
        );
      })}
      <circle
        className="marcador" cx={CX + Math.cos(angP) * (R2 + 12)} cy={CY - Math.sin(angP) * (R2 + 12)} r="4.5"
      />
    </svg>
  );
}
