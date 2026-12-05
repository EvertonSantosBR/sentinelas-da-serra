// Transforma a resposta de GET /api/heatmap no modelo que a view desenha:
// linhas (dias) x 24 colunas (horas), cor ja resolvida por celula, legenda,
// texto da dica e o estado (vazio / insuficiente / pronto).
// Funcao pura: recebe "agora" por parametro, nao toca DOM nem rede.
import { NIVEIS, nivelPorId, corDoNivel, faixaDoNivel } from './RiskModel.js';
import { num, rotuloDia, faixaHora, horaLocal, diaLocal } from './formato.js';

export const PASSOS_RAMPA = 6;
// abaixo disso a hora fica marcada como incompleta (textura listrada)
export const COBERTURA_MINIMA = 0.5;

export const METRICAS = {
  risco: {
    id: 'risco', rotulo: 'Risco',
    titulo: 'Nível de risco pela média do índice de Angström na hora',
  },
  temperatura: {
    id: 'temperatura', rotulo: 'Temperatura', unidade: '°C', casas: 1, passoMin: 0.5, rampa: 'temp',
    titulo: 'Temperatura média da hora (°C)',
  },
  umidade: {
    id: 'umidade', rotulo: 'Umidade', unidade: '%', casas: 0, passoMin: 1, rampa: 'umid',
    titulo: 'Umidade relativa média da hora (%)',
  },
};

function passoBonito(bruto) {
  const mag = 10 ** Math.floor(Math.log10(bruto));
  return [1, 2, 2.5, 5, 10].map(f => f * mag).find(p => p >= bruto - 1e-9);
}

/**
 * Classes de mesma largura com limites "redondos" cobrindo [min, max].
 * Se os dados ocupam poucas classes, a faixa e centralizada nelas.
 */
export function escalaSequencial(min, max, { n = PASSOS_RAMPA, passoMin = 1 } = {}) {
  if (min == null || max == null) return null;
  let passo = Math.max(passoMin, passoBonito((max - min) / n || passoMin));
  let ini = Math.floor(min / passo) * passo;
  while (ini + n * passo < max) {
    passo = passoBonito(passo * 1.01);
    ini = Math.floor(min / passo) * passo;
  }
  const usadas = Math.max(1, Math.ceil((max - ini) / passo - 1e-9));
  ini -= Math.floor((n - usadas) / 2) * passo;
  const arred = v => Math.round(v * 1000) / 1000;
  return { ini: arred(ini), passo, classes: Array.from({ length: n }, (_, i) => ({ de: arred(ini + i * passo), ate: arred(ini + (i + 1) * passo) })) };
}

export function classeDoValor(valor, escala) {
  if (valor == null || !escala) return null;
  const i = Math.floor((valor - escala.ini) / escala.passo + 1e-9);
  return Math.min(escala.classes.length - 1, Math.max(0, i));
}

function legenda(metrica, escala) {
  if (metrica.id === 'risco') {
    return NIVEIS.map((n, i) => ({ chave: n.id, cor: corDoNivel(n.id), rotulo: n.rotulo, icone: n.icone, detalhe: faixaDoNivel(i) }));
  }
  if (!escala) return [];
  return escala.classes.map((c, i) => ({
    chave: String(i),
    cor: `var(--seq-${metrica.rampa}-${i + 1})`,
    rotulo: `${num(c.de, metrica.casas)}–${num(c.ate, metrica.casas)}`,
    detalhe: null,
  }));
}

/** Texto da dica de uma celula com dados. */
export function descreverCelula(c, dia, metrica) {
  const nivel = nivelPorId(c.nivel);
  const pico = nivelPorId(c.nivelPico);
  const principal = metrica.id === 'risco'
    ? `${nivel.icone} Risco ${nivel.rotulo.toLowerCase()} · índice ${num(c.indice.media, 2)}`
    : `${num(c[metrica.id].media, metrica.casas)} ${metrica.unidade} em média`;
  const linhas = [
    { rotulo: 'Temperatura', valor: `${num(c.temperatura.media)} °C`, faixa: `${num(c.temperatura.min)}–${num(c.temperatura.max)}` },
    { rotulo: 'Umidade', valor: `${num(c.umidade.media, 0)} %`, faixa: `${num(c.umidade.min, 0)}–${num(c.umidade.max, 0)}` },
    { rotulo: 'Pior índice', valor: num(c.indice.min, 2), faixa: pico ? pico.rotulo : '' },
  ];
  return {
    titulo: `${rotuloDia(dia).completo} · ${faixaHora(c.hora)}`,
    principal,
    linhas,
    rodape: `${c.leituras} de 12 leituras${c.cobertura < COBERTURA_MINIMA ? ' · hora incompleta' : ''}`,
  };
}

/**
 * @param {object} resposta  corpo de GET /api/heatmap
 * @param {{metrica: 'risco'|'temperatura'|'umidade', agora: Date}} op
 */
export function criarModeloMapa(resposta, { metrica: idMetrica = 'risco', agora = new Date() } = {}) {
  const metrica = METRICAS[idMetrica] || METRICAS.risco;
  const fuso = resposta.fuso;
  const hoje = diaLocal(agora, fuso);
  const horaAgora = horaLocal(agora, fuso);
  const porChave = new Map(resposta.celulas.map(c => [`${c.dia}|${c.hora}`, c]));

  const ext = resposta.escalas[metrica.id];
  const escala = metrica.id === 'risco' ? null : escalaSequencial(ext?.min, ext?.max, metrica);
  const corDe = c => {
    if (metrica.id === 'risco') return corDoNivel(c.nivel);
    return `var(--seq-${metrica.rampa}-${classeDoValor(c[metrica.id].media, escala) + 1})`;
  };

  // dia mais recente no topo: o que importa primeiro e o agora
  const linhas = [...resposta.dias].reverse().map(dia => {
    const r = rotuloDia(dia);
    return {
      dia,
      semana: r.semana,
      numero: r.dia,
      ehHoje: dia === hoje,
      celulas: Array.from({ length: 24 }, (_, hora) => {
        const c = porChave.get(`${dia}|${hora}`);
        const chave = `${dia}|${hora}`;
        if (c) {
          return { chave, hora, tipo: 'dado', cor: corDe(c), incompleta: c.cobertura < COBERTURA_MINIMA, dica: descreverCelula(c, dia, metrica) };
        }
        const futuro = dia > hoje || (dia === hoje && hora > horaAgora);
        return {
          chave, hora, tipo: futuro ? 'futuro' : 'vazio', cor: null, incompleta: false,
          dica: futuro ? null : { titulo: `${r.completo} · ${faixaHora(hora)}`, principal: 'Sem leitura nesta hora', linhas: [], rodape: '' },
        };
      }),
    };
  });

  const { cobertura, suficiencia } = resposta;
  const estado = resposta.celulas.length === 0 ? 'vazio' : suficiencia.suficiente ? 'pronto' : 'insuficiente';

  return {
    metrica,
    estado,
    linhas,
    legenda: legenda(metrica, escala),
    temIncompletas: resposta.celulas.some(c => c.cobertura < COBERTURA_MINIMA),
    cobertura: {
      // conta desde a primeira leitura quando a estacao e mais nova que o periodo
      texto: cobertura.primeiraHora && cobertura.horasDesdePrimeira < cobertura.horasDecorridas
        ? `${cobertura.horasComDados} de ${cobertura.horasDesdePrimeira} h com leitura desde a primeira (${rotuloDia(cobertura.primeiraHora.dia).completo}, ${String(cobertura.primeiraHora.hora).padStart(2, '0')}h)`
        : `${cobertura.horasComDados} de ${cobertura.horasDecorridas} h com leitura`,
      leituras: `${cobertura.leituras.toLocaleString('pt-BR')} leituras`,
    },
    suficiencia: {
      ...suficiencia,
      texto: `${cobertura.horasComDados} de ${suficiencia.minimoHoras} horas mínimas para comparar dias e horários`,
    },
    destaque: destacar(resposta.celulas, metrica),
  };
}

// A hora que mais importa na metrica escolhida (pior risco, mais quente, mais seca)
function destacar(celulas, metrica) {
  if (!celulas.length) return null;
  const pior = {
    risco: (a, b) => (b.indice.media < a.indice.media ? b : a),
    temperatura: (a, b) => (b.temperatura.media > a.temperatura.media ? b : a),
    umidade: (a, b) => (b.umidade.media < a.umidade.media ? b : a),
  }[metrica.id];
  const c = celulas.reduce(pior);
  const quando = `${rotuloDia(c.dia).completo}, ${faixaHora(c.hora)}`;
  const rotulo = { risco: 'Hora de maior risco', temperatura: 'Hora mais quente', umidade: 'Hora mais seca' }[metrica.id];
  const valor = metrica.id === 'risco'
    ? `${nivelPorId(c.nivel).rotulo} · índice ${num(c.indice.media, 2)}`
    : `${num(c[metrica.id].media, metrica.casas)} ${metrica.unidade}`;
  return { rotulo, quando, valor, chave: `${c.dia}|${c.hora}` };
}
