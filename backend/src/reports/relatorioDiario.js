// Prepara os dados de um dia fechado para o PDF e o Excel (funcao pura).
// Recebe o resumo e as horas ja consolidados pelo banco, mais as leituras
// de 5 min, e devolve textos, series e cores prontos para desenhar.
import { NIVEIS, indiceAngstrom, nivelDoIndice } from '../models/RiskScale.js';

// cores para papel (fundo claro), mesma paleta do painel
export const COR_NIVEL = {
  baixo: '#3fa86a', moderado: '#4a8fd8', alto: '#d6ab1c', muito_alto: '#e0591a', critico: '#b0174c',
};
export const COR_TEMP = '#c36a38';
export const COR_UMID = '#00798f';
export const COR_INDICE = '#1d221f';

export const ROTULO_NIVEL = Object.fromEntries(NIVEIS.map(n => [n.id, n.rotulo]));

const EVENTO = {
  ativacao: e => `Conectou à rede ${e.ssid || 'Wi-Fi'}`,
  falha_sensor: () => 'Uma leitura do sensor falhou',
  reset_sensor: () => 'Sensor falhou 12 vezes seguidas; aparelho reiniciou',
  watchdog: () => 'Reiniciou depois de travar (watchdog)',
};

const fmtNum = (v, c = 1) => (v == null ? '—' : v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }));
const fmtHora = iso => (iso ? new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).format(new Date(iso)) : '—');
const fmtDiaLongo = dia => new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${dia}T12:00:00Z`));

// minutos desde a meia-noite local (Sao Paulo, UTC-3)
export function minutoDoDia(iso) {
  const d = new Date(new Date(iso).getTime() - 3 * 3600e3);
  return d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60;
}

export function montarRelatorio({ resumo, horas, leituras, dispositivo, leiturasPorDia = 288 }) {
  const serie = leituras.map(l => ({
    ...l,
    minuto: minutoDoDia(l.registradoEm),
    indice: indiceAngstrom(l.temperatura, l.umidade),
  })).map(l => ({ ...l, nivel: nivelDoIndice(l.indice) }));

  const porHora = Array.from({ length: 24 }, (_, h) => {
    const x = horas.find(y => y.hora === h);
    return x ? { ...x, nivel: nivelDoIndice(x.indice.media) } : { hora: h, leituras: 0, nivel: null };
  });

  const horasPorNivel = NIVEIS.map(n => ({ id: n.id, rotulo: n.rotulo, horas: Number(resumo.horasPorNivel[n.id] || 0), cor: COR_NIVEL[n.id] }));

  return {
    titulo: dispositivo.nome,
    local: dispositivo.localidade,
    deviceId: resumo.deviceId,
    dia: resumo.dia,
    diaExtenso: fmtDiaLongo(resumo.dia),
    predominante: { id: resumo.nivelPredominante, rotulo: ROTULO_NIVEL[resumo.nivelPredominante], cor: COR_NIVEL[resumo.nivelPredominante] },
    pior: { id: resumo.nivelPior, rotulo: ROTULO_NIVEL[resumo.nivelPior], cor: COR_NIVEL[resumo.nivelPior], quando: fmtHora(resumo.indice.minEm), indice: fmtNum(resumo.indice.min, 2) },
    horasPorNivel,
    cobertura: {
      leituras: resumo.leituras,
      esperadas: leiturasPorDia,
      percentual: Math.min(100, Math.round((resumo.leituras / leiturasPorDia) * 100)),
      horas: resumo.horasComDados,
    },
    estatisticas: [
      { rotulo: 'Temperatura', media: `${fmtNum(resumo.temperatura.media)} °C`, min: `${fmtNum(resumo.temperatura.min)} °C às ${fmtHora(resumo.temperatura.minEm)}`, max: `${fmtNum(resumo.temperatura.max)} °C às ${fmtHora(resumo.temperatura.maxEm)}` },
      { rotulo: 'Umidade', media: `${fmtNum(resumo.umidade.media, 0)} %`, min: `${fmtNum(resumo.umidade.min, 0)} % às ${fmtHora(resumo.umidade.minEm)}`, max: `${fmtNum(resumo.umidade.max, 0)} %` },
      { rotulo: 'Índice de Angström', media: fmtNum(resumo.indice.media, 2), min: `${fmtNum(resumo.indice.min, 2)} às ${fmtHora(resumo.indice.minEm)}`, max: '—' },
    ],
    serie,
    porHora,
    eventos: resumo.eventos.map(e => ({ quando: fmtHora(e.registradoEm), texto: (EVENTO[e.tipo] || (() => e.tipo))(e) })),
  };
}

export { fmtNum, fmtHora };
