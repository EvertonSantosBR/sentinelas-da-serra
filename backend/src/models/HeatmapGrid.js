// Monta a grade dia x hora a partir das linhas agregadas pelo banco.
// Funcao pura (sem rede, sem relogio implicito): facil de testar.
import { nivelDoIndice, faixasDeRisco } from './RiskScale.js';

const fmtDia = fuso => new Intl.DateTimeFormat('en-CA', { timeZone: fuso, year: 'numeric', month: '2-digit', day: '2-digit' });
const fmtHora = fuso => new Intl.DateTimeFormat('en-GB', { timeZone: fuso, hour: '2-digit', hourCycle: 'h23' });

export function diaLocal(data, fuso) {
  return fmtDia(fuso).format(data); // AAAA-MM-DD
}

export function horaLocal(data, fuso) {
  return Number(fmtHora(fuso).format(data));
}

export function somarDias(diaIso, n) {
  const d = new Date(`${diaIso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function extremos(valores) {
  const v = valores.filter(x => x != null);
  return v.length ? { min: Math.min(...v), max: Math.max(...v) } : null;
}

/**
 * @param {Array} linhas  saida de DeviceTelemetryModel.agregacaoHoraria
 * @param {{dias:number, agora:Date, fuso:string, leiturasPorHora:number, minimoHoras?:number}} op
 */
export function montarMapaDeCalor(linhas, { dias, agora, fuso, leiturasPorHora, minimoHoras = 24 }) {
  const hoje = diaLocal(agora, fuso);
  const listaDias = Array.from({ length: dias }, (_, i) => somarDias(hoje, i - (dias - 1)));
  const noPeriodo = new Set(listaDias);

  const celulas = linhas
    .filter(l => noPeriodo.has(l.dia) && l.hora >= 0 && l.hora <= 23 && l.leituras > 0)
    .map(l => ({
      ...l,
      cobertura: Math.min(1, Math.round((l.leituras / leiturasPorHora) * 100) / 100),
      nivel: nivelDoIndice(l.indice.media),
      nivelPico: nivelDoIndice(l.indice.min), // pior momento dentro da hora
    }));

  const horaAgora = horaLocal(agora, fuso);
  const horasDecorridas = (dias - 1) * 24 + horaAgora + 1;
  // a estacao pode ser mais nova que o periodo: conta tambem desde a 1a hora com dados
  const primeira = celulas[0];
  const horasDesdePrimeira = primeira
    ? (listaDias.length - 1 - listaDias.indexOf(primeira.dia)) * 24 + horaAgora - primeira.hora + 1
    : 0;
  const leituras = celulas.reduce((s, c) => s + c.leituras, 0);
  const horasComDados = celulas.length;

  return {
    fuso,
    geradoEm: agora.toISOString(),
    dias: listaDias,
    celulas,
    escalas: {
      temperatura: extremos(celulas.map(c => c.temperatura.media)),
      umidade: extremos(celulas.map(c => c.umidade.media)),
      indice: extremos(celulas.map(c => c.indice.media)),
    },
    cobertura: {
      horasComDados,
      horasDecorridas,
      horasDesdePrimeira,
      leituras,
      leiturasEsperadas: horasDecorridas * leiturasPorHora,
      primeiraHora: celulas[0] ? { dia: celulas[0].dia, hora: celulas[0].hora } : null,
      ultimaHora: celulas.at(-1) ? { dia: celulas.at(-1).dia, hora: celulas.at(-1).hora } : null,
    },
    suficiencia: {
      suficiente: horasComDados >= minimoHoras,
      minimoHoras,
      faltam: Math.max(0, minimoHoras - horasComDados),
    },
    faixasRisco: faixasDeRisco(),
  };
}
