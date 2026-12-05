// Grafico de linha em SVG puro: eixo unico, linha 2px, area suave,
// mira + dica ao tocar/passar o mouse, quebra a linha quando faltam dados.

const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
};

const fmtHora = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });
const fmtDia = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: '2-digit' });
const fmtCompleto = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

function escalaBonita(min, max, n = 4) {
  const bruto = (max - min) / n || 1;
  const mag = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 2.5, 5, 10].map(f => f * mag).find(p => p >= bruto);
  const ini = Math.floor(min / passo) * passo;
  const fim = Math.ceil(max / passo) * passo;
  const marcas = [];
  for (let v = ini; v <= fim + passo / 2; v += passo) marcas.push(+v.toFixed(6));
  return { ini, fim, marcas };
}

/**
 * @param {HTMLElement} alvo
 * @param {{t:number, v:number}[]} pontos  t em ms
 * @param {object} op  { cor, unidade, casas, piso, teto, faixas:[{de,ate,cor}], rotuloValor(v), titulo }
 */
export function graficoLinha(alvo, pontos, op = {}) {
  alvo.innerHTML = '';
  alvo.classList.add('grafico');
  if (!pontos.length) {
    alvo.innerHTML = '<div class="vazio">Sem leituras neste período.</div>';
    return;
  }
  // desenha na largura real do elemento: texto do eixo fica sempre com 10px
  const W = Math.max(280, Math.round(alvo.clientWidth || 640));
  const H = W < 500 ? 180 : 210, m = { e: 36, d: 8, t: 12, b: 24 };
  alvo._redesenhar = () => graficoLinha(alvo, pontos, op);
  const iw = W - m.e - m.d, ih = H - m.t - m.b;

  const vs = pontos.map(p => p.v);
  let vmin = Math.min(...vs), vmax = Math.max(...vs);
  if (op.piso != null) vmin = Math.min(vmin, op.piso);
  if (op.teto != null) vmax = Math.max(vmax, op.teto);
  if (vmax - vmin < 2) { vmin -= 1; vmax += 1; }
  const esc = escalaBonita(vmin, vmax);
  const t0 = pontos[0].t, t1 = pontos.at(-1).t || t0 + 1;
  const x = t => m.e + ((t - t0) / (t1 - t0 || 1)) * iw;
  const y = v => m.t + ih - ((v - esc.ini) / (esc.fim - esc.ini)) * ih;

  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': op.titulo || 'gráfico' });

  // faixas de fundo (ex.: niveis de risco)
  if (op.faixas) {
    for (const f of op.faixas) {
      const a = Math.max(f.de, esc.ini), b = Math.min(f.ate, esc.fim);
      if (b <= a) continue;
      svg.append(el('rect', { x: m.e, width: iw, y: y(b), height: y(a) - y(b), fill: f.cor, opacity: .1 }));
    }
  }

  // eixo y
  const gE = el('g', { class: 'eixo' });
  for (const v of esc.marcas) {
    gE.append(el('line', { x1: m.e, x2: W - m.d, y1: y(v), y2: y(v) }));
    const tx = el('text', { x: m.e - 8, y: y(v) + 3.5, 'text-anchor': 'end' });
    tx.textContent = op.rotuloValor ? op.rotuloValor(v) : v;
    gE.append(tx);
  }
  // eixo x: ~5 marcas
  const span = t1 - t0;
  const nX = W < 420 ? 4 : 5;
  for (let i = 0; i < nX; i++) {
    const t = t0 + (span * i) / (nX - 1);
    const tx = el('text', { x: x(t), y: H - 6, 'text-anchor': i === 0 ? 'start' : i === nX - 1 ? 'end' : 'middle' });
    tx.textContent = span > 36 * 3600e3 ? fmtDia.format(t) : fmtHora.format(t);
    gE.append(tx);
  }
  svg.append(gE);

  // segmentos (quebra quando falta dado por mais de 20 min)
  const segs = [];
  let atual = [];
  pontos.forEach((p, i) => {
    if (i && p.t - pontos[i - 1].t > 20 * 60e3) { segs.push(atual); atual = []; }
    atual.push(p);
  });
  segs.push(atual);
  for (const s of segs) {
    if (!s.length) continue;
    const d = s.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`).join('');
    if (s.length > 1 && op.area !== false) {
      svg.append(el('path', { class: 'area', fill: op.cor, d: `${d}L${x(s.at(-1).t).toFixed(1)} ${m.t + ih}L${x(s[0].t).toFixed(1)} ${m.t + ih}Z` }));
    }
    svg.append(el('path', { class: 'linha', stroke: op.cor, d }));
    if (s.length === 1) svg.append(el('circle', { cx: x(s[0].t), cy: y(s[0].v), r: 3, fill: op.cor }));
  }

  // ultimo ponto destacado
  const ult = pontos.at(-1);
  svg.append(el('circle', { class: 'ponto', cx: x(ult.t), cy: y(ult.v), r: 4.5, fill: op.cor }));

  // camada de interacao
  const mira = el('line', { class: 'mira', y1: m.t, y2: m.t + ih, visibility: 'hidden' });
  const marcador = el('circle', { class: 'ponto', r: 5, fill: op.cor, visibility: 'hidden' });
  const captura = el('rect', { x: m.e, y: 0, width: iw, height: H, fill: 'transparent' });
  svg.append(mira, marcador, captura);
  alvo.append(svg);

  const dica = document.createElement('div');
  dica.className = 'dica';
  dica.hidden = true;
  alvo.append(dica);

  const mostrar = ev => {
    const r = svg.getBoundingClientRect();
    const px = ((ev.clientX - r.left) / r.width) * W;
    const t = t0 + ((px - m.e) / iw) * (t1 - t0);
    let melhor = pontos[0];
    for (const p of pontos) if (Math.abs(p.t - t) < Math.abs(melhor.t - t)) melhor = p;
    const cx = x(melhor.t), cy = y(melhor.v);
    mira.setAttribute('x1', cx); mira.setAttribute('x2', cx); mira.setAttribute('visibility', 'visible');
    marcador.setAttribute('cx', cx); marcador.setAttribute('cy', cy); marcador.setAttribute('visibility', 'visible');
    dica.hidden = false;
    const valor = op.rotuloDica ? op.rotuloDica(melhor) : `${melhor.v.toFixed(op.casas ?? 1)}${op.unidade || ''}`;
    dica.innerHTML = `<b>${valor}</b><br>${fmtCompleto.format(melhor.t)}`;
    const left = Math.min(Math.max((cx / W) * r.width, 70), r.width - 70);
    dica.style.left = `${left}px`;
    dica.style.top = `${(cy / H) * r.height}px`;
  };
  const esconder = () => {
    mira.setAttribute('visibility', 'hidden');
    marcador.setAttribute('visibility', 'hidden');
    dica.hidden = true;
  };
  captura.addEventListener('pointermove', mostrar);
  captura.addEventListener('pointerdown', mostrar);
  captura.addEventListener('pointerleave', esconder);
}

// redesenha os graficos quando a largura muda (girar o celular, redimensionar)
let larguraAnterior = window.innerWidth;
let espera;
window.addEventListener('resize', () => {
  if (Math.abs(window.innerWidth - larguraAnterior) < 8) return;
  larguraAnterior = window.innerWidth;
  clearTimeout(espera);
  espera = setTimeout(() => document.querySelectorAll('.grafico').forEach(g => g._redesenhar?.()), 150);
});
