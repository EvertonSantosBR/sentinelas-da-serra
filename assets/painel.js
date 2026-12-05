import { listarDispositivos, buscarLeituras, ouvirNovasLeituras, MODO_DEMO } from './dados.js';
import { MINUTOS_ONLINE } from './config.js';
import { NIVEIS, nivel, indiceAngstrom, posicaoMostrador, pontoOrvalho, sensacaoTermica, regra303030 } from './risco.js';
import { graficoLinha } from './graficos.js';
import { desenharTopografia, SIMBOLO } from './topo.js';

const $ = s => document.querySelector(s);
const cor = id => getComputedStyle(document.documentElement).getPropertyValue(`--r-${id}`).trim();
const num = (v, c = 1) => v == null ? '—' : v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
const fmtQuando = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

const estado = { dispositivos: [], atual: null, horas: 24, leituras: [] };

desenharTopografia();
$('#simbolo').innerHTML = SIMBOLO;
if (MODO_DEMO) $('#avisoDemo').hidden = false;

// ------------------------------------------------------------
// Mostrador (placa de risco)
// ------------------------------------------------------------
function montarMostrador() {
  const svg = $('#mostrador');
  const cx = 160, cy = 170, R = 142, r = 96;
  const ponto = (ang, raio) => [cx + Math.cos(ang) * raio, cy - Math.sin(ang) * raio];
  let html = '';
  NIVEIS.forEach((n, i) => {
    const a0 = Math.PI - (i / NIVEIS.length) * Math.PI;
    const a1 = Math.PI - ((i + 1) / NIVEIS.length) * Math.PI;
    const [x0, y0] = ponto(a0, R), [x1, y1] = ponto(a1, R);
    const [x2, y2] = ponto(a1, r), [x3, y3] = ponto(a0, r);
    html += `<path class="setor" fill="${cor(n.id)}" d="M${x0} ${y0} A${R} ${R} 0 0 1 ${x1} ${y1} L${x2} ${y2} A${r} ${r} 0 0 0 ${x3} ${y3}Z"/>`;
    const meio = (a0 + a1) / 2;
    const [tx, ty] = ponto(meio, R + 12);
    const anc = Math.cos(meio) > .3 ? 'start' : Math.cos(meio) < -.3 ? 'end' : 'middle';
    html += `<text x="${tx}" y="${ty}" text-anchor="${anc}">${n.rotulo}</text>`;
  });
  // marcas internas
  for (let k = 0; k <= 20; k++) {
    const a = Math.PI - (k / 20) * Math.PI;
    const [x0, y0] = ponto(a, r - 6), [x1, y1] = ponto(a, r - (k % 4 === 0 ? 14 : 10));
    html += `<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" stroke="var(--veio)" stroke-width="${k % 4 === 0 ? 2 : 1}"/>`;
  }
  html += `<g class="ponteiro" id="ponteiro" style="transform: rotate(-90deg)">
      <path d="M${cx - 5} ${cy} L${cx} ${cy - R + 8} L${cx + 5} ${cy} Z" fill="var(--papel)"/>
      <circle cx="${cx}" cy="${cy}" r="11" fill="var(--papel)"/>
      <circle cx="${cx}" cy="${cy}" r="4" fill="var(--tora)"/>
    </g>`;
  svg.innerHTML = html;
}

function atualizarMostrador(t, u) {
  const i = indiceAngstrom(t, u);
  const n = nivel(t, u);
  const pos = posicaoMostrador(i);
  $('#ponteiro').style.transform = `rotate(${-90 + pos * 180}deg)`;
  const v = $('#veredito');
  if (!n) {
    v.style.removeProperty('--cor-nivel');
    return;
  }
  v.style.setProperty('--cor-nivel', cor(n.id));
  v.innerHTML = `
    <div class="nivel"><span class="icone" aria-hidden="true">${n.icone}</span><span>${n.rotulo}</span></div>
    <span class="faixa"></span>
    <p>${n.conselho}</p>`;
  $('#mostrador').setAttribute('aria-label', `Risco ${n.rotulo}, índice ${num(i, 2)}`);
  $('#indice').innerHTML = `Índice de Angström <b>${num(i, 2)}</b>`;
}

// ------------------------------------------------------------
function minutosDesde(iso) { return iso ? (Date.now() - new Date(iso)) / 60e3 : Infinity; }

function textoTempo(min) {
  if (!isFinite(min)) return 'sem sinal';
  if (min < 1) return 'agora';
  if (min < 60) return `há ${Math.round(min)} min`;
  if (min < 48 * 60) return `há ${Math.round(min / 60)} h`;
  return `há ${Math.round(min / 1440)} dias`;
}

function atualizarStatus() {
  const d = estado.atual;
  const p = $('#status');
  if (!d) { p.className = 'pilula'; p.lastElementChild.textContent = 'nenhuma estação'; return; }
  const min = minutosDesde(d.visto_em);
  const noAr = min <= MINUTOS_ONLINE;
  p.className = `pilula ${noAr ? 'no-ar' : 'fora'}`;
  p.lastElementChild.textContent = `${noAr ? 'no ar' : 'fora do ar'} · ${textoTempo(min)}`;
}

function desenharChips() {
  const nav = $('#chips');
  nav.hidden = estado.dispositivos.length < 2;
  nav.innerHTML = estado.dispositivos.map(d => {
    const n = nivel(d.temperatura, d.umidade);
    return `<button class="chip" data-id="${d.device_id}" aria-pressed="${d.device_id === estado.atual?.device_id}">
      ${d.nome}<small>${n ? n.icone + ' ' + n.rotulo : 'sem leitura'} · ${d.localidade || d.device_id}</small></button>`;
  }).join('');
}

function desenharMedidas() {
  const ls = estado.leituras.filter(l => l.tipo === 'leitura');
  const ult = ls.at(-1);
  const t = ult?.temperatura ?? estado.atual?.temperatura ?? null;
  const u = ult?.umidade ?? estado.atual?.umidade ?? null;
  const dia = ls.filter(l => minutosDesde(l.registrado_em) <= 1440);
  const ext = (k, f) => dia.length ? f(...dia.map(l => l[k])) : null;
  const po = pontoOrvalho(t, u), st = sensacaoTermica(t, u);

  $('#medidas').innerHTML = `
    <div class="cartao medida"><span class="rotulo">Temperatura</span>
      <div class="valor">${num(t)}<span>°C</span></div>
      <div class="extra">24 h: ${num(ext('temperatura', Math.min))} a ${num(ext('temperatura', Math.max))} °C</div></div>
    <div class="cartao medida"><span class="rotulo">Umidade</span>
      <div class="valor">${num(u, 0)}<span>%</span></div>
      <div class="extra">24 h: ${num(ext('umidade', Math.min), 0)} a ${num(ext('umidade', Math.max), 0)} %</div></div>
    <div class="cartao medida"><span class="rotulo">Ponto de orvalho</span>
      <div class="valor">${num(po)}<span>°C</span></div>
      <div class="extra">${po == null ? '' : (t - po) > 15 ? 'Ar muito seco: vegetação perde água' : 'Ar com alguma umidade'}</div></div>
    <div class="cartao medida"><span class="rotulo">Sensação</span>
      <div class="valor">${num(st)}<span>°C</span></div>
      <div class="extra">${st != null && st >= 32 ? 'Calor forte: atenção a brigadistas' : 'Índice de calor'}</div></div>`;

  const r = regra303030(t, u);
  $('#regra').innerHTML = `
    <div class="${r.temperatura ? 'sim' : ''}"><b>${num(t, 0)}°</b><small>temp. &gt; 30 °C<br>${r.temperatura ? '✔ atingido' : '— não'}</small></div>
    <div class="${r.umidade ? 'sim' : ''}"><b>${num(u, 0)}%</b><small>umidade &lt; 30 %<br>${r.umidade ? '✔ atingido' : '— não'}</small></div>
    <div class="nd"><b>?</b><small>vento &gt; 30 km/h<br>sem sensor</small></div>`;

  atualizarMostrador(t, u);
  $('#local').textContent = estado.atual ? (estado.atual.localidade || estado.atual.nome) : '';
}

const DESCR = {
  ativacao: ['⚑', 'Primeira ativação nesta rede', l => l.ssid ? `Wi-Fi “${l.ssid}”` : ''],
  falha_sensor: ['⚠', 'Leitura do sensor falhou', () => 'Sinal 999 · confira fios do DHT22'],
  reset_sensor: ['↻', 'Sensor falhou 12 vezes seguidas', () => 'Sinal 777 · a placa reiniciou'],
  watchdog: ['⏻', 'Reinício pelo watchdog', () => 'Sinal 666 · o programa travou e voltou'],
};

function desenharEventos() {
  const ev = estado.leituras.filter(l => l.tipo !== 'leitura').slice(-8).reverse();
  $('#eventos').innerHTML = ev.length ? ev.map(l => {
    const [ic, tit, sub] = DESCR[l.tipo];
    return `<li><span class="ic" aria-hidden="true">${ic}</span><span class="desc">${tit}<small>${sub(l)}</small></span><span class="quando">${fmtQuando.format(new Date(l.registrado_em))}</span></li>`;
  }).join('') : '<li><span class="ic">✓</span><span class="desc">Nenhuma ocorrência no período<small>Sensor e conexão estáveis</small></span><span></span></li>';
}

function desenharGraficos() {
  const ls = estado.leituras.filter(l => l.tipo === 'leitura');
  const p = k => ls.map(l => ({ t: +new Date(l.registrado_em), v: l[k], l }));
  const corTemp = '#d39a6a', corUmid = getComputedStyle(document.documentElement).getPropertyValue('--liquen').trim();
  const corIdx = getComputedStyle(document.documentElement).getPropertyValue('--papel').trim();

  const pontosRisco = ls.map(l => ({ t: +new Date(l.registrado_em), v: indiceAngstrom(l.temperatura, l.umidade), l }));
  graficoLinha($('#gRisco'), pontosRisco, {
    cor: corIdx, casas: 2, titulo: 'Índice de risco ao longo do tempo', piso: 1.5, teto: 4.5, area: false,
    faixas: [
      { de: -10, ate: 2, cor: cor('critico') }, { de: 2, ate: 2.5, cor: cor('muito_alto') },
      { de: 2.5, ate: 3, cor: cor('alto') }, { de: 3, ate: 4, cor: cor('moderado') }, { de: 4, ate: 20, cor: cor('baixo') },
    ],
    rotuloValor: v => v.toLocaleString('pt-BR'),
    rotuloDica: p => { const n = nivel(p.l.temperatura, p.l.umidade); return `${num(p.v, 2)} · ${n.icone} ${n.rotulo}`; },
  });
  graficoLinha($('#gTemp'), p('temperatura'), { cor: corTemp, unidade: ' °C', titulo: 'Temperatura ao longo do tempo' });
  graficoLinha($('#gUmid'), p('umidade'), { cor: corUmid, unidade: ' %', casas: 0, titulo: 'Umidade ao longo do tempo', piso: 0, teto: 100 });
  if (!$('#tabela').hidden) desenharTabela();
}

function desenharTabela() {
  const ls = estado.leituras.filter(l => l.tipo === 'leitura').slice().reverse();
  $('#tabela').innerHTML = `<table><thead><tr><th>Quando</th><th>Temp.</th><th>Umid.</th><th>Risco</th></tr></thead><tbody>${
    ls.map(l => { const n = nivel(l.temperatura, l.umidade);
      return `<tr><td>${fmtQuando.format(new Date(l.registrado_em))}</td><td>${num(l.temperatura)} °C</td><td>${num(l.umidade, 0)} %</td><td><span class="marca-nivel" style="--c:${cor(n.id)}">${n.rotulo}</span></td></tr>`;
    }).join('')}</tbody></table>`;
}

function desenharEscala() {
  const faixas = ['≥ 4,0', '3,0 – 4,0', '2,5 – 3,0', '2,0 – 2,5', '< 2,0'];
  $('#escala').innerHTML = NIVEIS.map((n, i) =>
    `<div><span class="sw" style="--c:${cor(n.id)}">${n.icone}</span><span>${n.rotulo}</span><small>índice ${faixas[i]}</small></div>`).join('');
}

// ------------------------------------------------------------
async function carregarLeituras() {
  if (!estado.atual) return;
  estado.leituras = await buscarLeituras(estado.atual.device_id, estado.horas);
  desenharMedidas();
  desenharEventos();
  desenharGraficos();
}

async function iniciar() {
  montarMostrador();
  desenharEscala();
  try {
    estado.dispositivos = await listarDispositivos();
  } catch (e) {
    console.error(e);
    $('#status').className = 'pilula fora';
    $('#status').lastElementChild.textContent = 'erro ao ler o banco';
    return;
  }
  const salvo = localStorage.getItem('sentinela-atual');
  estado.atual = estado.dispositivos.find(d => d.device_id === salvo) || estado.dispositivos[0] || null;
  desenharChips();
  atualizarStatus();
  if (!estado.atual) {
    $('#veredito p').textContent = 'Nenhuma estação enviou dados ainda. Ligue a placa e configure o Wi-Fi.';
    return;
  }
  await carregarLeituras();
}

$('#chips').addEventListener('click', async e => {
  const b = e.target.closest('.chip');
  if (!b) return;
  estado.atual = estado.dispositivos.find(d => d.device_id === b.dataset.id);
  localStorage.setItem('sentinela-atual', estado.atual.device_id);
  desenharChips(); atualizarStatus();
  await carregarLeituras();
});

$('#periodo').addEventListener('click', async e => {
  const b = e.target.closest('button');
  if (!b) return;
  estado.horas = +b.dataset.h;
  for (const x of $('#periodo').children) x.setAttribute('aria-pressed', x === b);
  await carregarLeituras();
});

$('#verTabela').addEventListener('click', () => {
  const t = $('#tabela');
  t.hidden = !t.hidden;
  $('#verTabela').setAttribute('aria-expanded', !t.hidden);
  $('#verTabela').textContent = t.hidden ? 'Ver tabela de leituras' : 'Esconder tabela';
  if (!t.hidden) desenharTabela();
});

// tempo real: nova leitura chega -> atualiza sem recarregar
ouvirNovasLeituras(async nova => {
  const d = estado.dispositivos.find(x => x.device_id === nova.device_id);
  if (!d) { estado.dispositivos = await listarDispositivos(); if (!estado.atual) estado.atual = estado.dispositivos[0]; desenharChips(); }
  else {
    d.visto_em = nova.registrado_em;
    if (nova.tipo === 'leitura') Object.assign(d, { temperatura: Number(nova.temperatura), umidade: Number(nova.umidade) });
  }
  if (estado.atual && nova.device_id === estado.atual.device_id) {
    estado.atual = estado.dispositivos.find(x => x.device_id === nova.device_id);
    estado.leituras.push({ ...nova, temperatura: nova.temperatura == null ? null : Number(nova.temperatura), umidade: nova.umidade == null ? null : Number(nova.umidade) });
    desenharMedidas(); desenharEventos(); desenharGraficos();
  }
  desenharChips(); atualizarStatus();
});

setInterval(atualizarStatus, 30e3);
setInterval(async () => { // reserva caso o tempo real caia
  if (document.hidden || MODO_DEMO) return;
  try { estado.dispositivos = await listarDispositivos(); estado.atual = estado.dispositivos.find(d => d.device_id === estado.atual?.device_id) || estado.atual; await carregarLeituras(); atualizarStatus(); } catch {}
}, 5 * 60e3);

iniciar();
