// Mostrador semicircular: 5 setores (um por nivel) e ponteiro na posicao
// do indice atual. O rotulo de cada setor garante leitura sem depender da cor.
import { NIVEIS, corDoNivel } from '../../models/RiskModel.js';

const CX = 160, CY = 170, R = 142, r = 96;
const ponto = (ang, raio) => [CX + Math.cos(ang) * raio, CY - Math.sin(ang) * raio];

export function RiskDial({ posicao, rotulo }) {
  return (
    <svg className="mostrador" viewBox="-56 0 432 186" role="img" aria-label={rotulo}>
      {NIVEIS.map((n, i) => {
        const a0 = Math.PI - (i / NIVEIS.length) * Math.PI;
        const a1 = Math.PI - ((i + 1) / NIVEIS.length) * Math.PI;
        const [x0, y0] = ponto(a0, R), [x1, y1] = ponto(a1, R);
        const [x2, y2] = ponto(a1, r), [x3, y3] = ponto(a0, r);
        const meio = (a0 + a1) / 2;
        const [tx, ty] = ponto(meio, R + 12);
        const anc = Math.cos(meio) > 0.3 ? 'start' : Math.cos(meio) < -0.3 ? 'end' : 'middle';
        return (
          <g key={n.id}>
            <path className="setor" fill={corDoNivel(n.id)} d={`M${x0} ${y0} A${R} ${R} 0 0 1 ${x1} ${y1} L${x2} ${y2} A${r} ${r} 0 0 0 ${x3} ${y3}Z`} />
            <text x={tx} y={ty} textAnchor={anc}>{n.rotulo}</text>
          </g>
        );
      })}
      {Array.from({ length: 21 }, (_, k) => {
        const a = Math.PI - (k / 20) * Math.PI;
        const [x0, y0] = ponto(a, r - 6), [x1, y1] = ponto(a, r - (k % 4 === 0 ? 14 : 10));
        return <line key={k} x1={x0} y1={y0} x2={x1} y2={y1} stroke="var(--veio)" strokeWidth={k % 4 === 0 ? 2 : 1} />;
      })}
      <g className="ponteiro" style={{ transform: `rotate(${-90 + (posicao ?? 0) * 180}deg)` }}>
        <path d={`M${CX - 5} ${CY} L${CX} ${CY - R + 8} L${CX + 5} ${CY} Z`} fill="var(--papel)" />
        <circle cx={CX} cy={CY} r="11" fill="var(--papel)" />
        <circle cx={CX} cy={CY} r="4" fill="var(--tora)" />
      </g>
    </svg>
  );
}
