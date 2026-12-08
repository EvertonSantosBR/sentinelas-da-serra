// Formatacao pt-BR compartilhada pelos models de apresentacao.

export function num(v, casas = 1) {
  if (v == null || Number.isNaN(v)) return '—';
  return v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
}

export function comSinal(v, casas = 1) {
  if (v == null) return null;
  const s = num(Math.abs(v), casas);
  return v > 0 ? `+${s}` : v < 0 ? `−${s}` : s;
}

const fmtDiaSemana = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'UTC' });
const fmtDiaMes = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', timeZone: 'UTC' });

// "2026-12-05" -> { semana: "sáb", dia: "05", completo: "sáb, 05 de dez." }
export function rotuloDia(diaIso) {
  const d = new Date(`${diaIso}T12:00:00Z`);
  const semana = fmtDiaSemana.format(d).replace('.', '');
  return { semana, dia: diaIso.slice(8, 10), completo: `${semana}, ${fmtDiaMes.format(d)}` };
}

export const faixaHora = h => `${String(h).padStart(2, '0')}h–${String((h + 1) % 24).padStart(2, '0')}h`;

export function horaLocal(data, fuso) {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: fuso, hour: '2-digit', hourCycle: 'h23' }).format(data));
}

export function diaLocal(data, fuso) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: fuso, year: 'numeric', month: '2-digit', day: '2-digit' }).format(data);
}

export function tempoDesde(iso, agora = new Date()) {
  if (!iso) return 'sem sinal';
  const min = (agora - new Date(iso)) / 60e3;
  if (min < 1) return 'agora';
  if (min < 60) return `há ${Math.round(min)} min`;
  if (min < 48 * 60) return `há ${Math.round(min / 60)} h`;
  return `há ${Math.round(min / 1440)} dias`;
}

const fmtHoraMin = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
export const horaMinuto = iso => (iso ? fmtHoraMin.format(new Date(iso)) : '—');

// "Bom dia" / "Boa tarde" / "Boa noite" pela hora de Brasilia
export function saudacao(agora = new Date(), fuso = 'America/Sao_Paulo') {
  const h = horaLocal(agora, fuso);
  return h < 5 ? 'Boa noite' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}

const fmtDataLonga = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Sao_Paulo' });
export const dataLonga = (agora = new Date()) => fmtDataLonga.format(agora);
