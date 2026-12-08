// Grafico "Ultimas 24 horas": uma barra por hora, altura = metrica escolhida,
// cor = nivel de risco daquela hora. Usa a mesma resposta de GET /api/heatmap
// (media de cada hora), entao nao faz pedido extra a API.
// Funcao pura: recebe "agora" por parametro, nao toca DOM nem rede.
import { NIVEIS, nivelPorId, corDoNivel } from './RiskModel.js';
import { num, faixaHora, horaLocal, diaLocal, rotuloDia } from './formato.js';

export const METRICAS_TENDENCIA = {
  temperatura: { id: 'temperatura', rotulo: 'Temperatura', unidade: '°C', casas: 1 },
  umidade:     { id: 'umidade',     rotulo: 'Umidade',     unidade: '%',  casas: 0, topoFixo: 100 },
  indice:      { id: 'indice',      rotulo: 'Índice',      unidade: '',   casas: 2, nota: 'quanto menor o índice, maior o risco' },
};

const LEITURAS_POR_HORA = 12;

// eixo y a partir do zero, com 3 a 5 divisoes "redondas": fica a que
// encosta mais no maximo (menos espaco vazio no topo do grafico)
export function escalaY(maximo) {
  let melhor = null;
  for (const divisoes of [4, 5, 3]) {
    const bruto = Math.max(maximo, 1e-6) / divisoes;
    const mag = 10 ** Math.floor(Math.log10(bruto));
    const passo = [1, 2, 2.5, 5, 10].map(f => f * mag).find(p => p >= bruto - 1e-9);
    if (!melhor || passo * divisoes < melhor.topo - 1e-9) melhor = { topo: passo * divisoes, passo, divisoes };
  }
  const { topo, passo, divisoes } = melhor;
  return { topo, ticks: Array.from({ length: divisoes + 1 }, (_, i) => +(i * passo).toFixed(6)) };
}

const comUnidade = (v, m) => `${num(v, m.casas)}${m.unidade ? ` ${m.unidade}` : ''}`;

export function criarModeloTendencia(mapa, { metrica = 'temperatura', agora = new Date() } = {}) {
  const m = METRICAS_TENDENCIA[metrica] || METRICAS_TENDENCIA.temperatura;
  const fuso = mapa?.fuso || 'America/Sao_Paulo';
  const porChave = new Map((mapa?.celulas || []).map(c => [`${c.dia}|${c.hora}`, c]));
  const hoje = diaLocal(agora, fuso);

  const brutas = Array.from({ length: 24 }, (_, i) => {
    const t = new Date(agora.getTime() - (23 - i) * 3600e3);
    const dia = diaLocal(t, fuso);
    const hora = horaLocal(t, fuso);
    const c = porChave.get(`${dia}|${hora}`) || null;
    return { dia, hora, c, valor: c?.[m.id]?.media ?? null };
  });

  const comDado = brutas.filter(b => b.valor != null);
  if (!comDado.length) return { estado: 'vazio', metrica: m, barras: [], legenda: [] };

  const maximo = Math.max(...comDado.map(b => b.valor));
  const escala = escalaY(m.topoFixo ?? maximo * 1.08);

  const barras = brutas.map((b, i) => {
    const nivel = b.c ? nivelPorId(b.c.nivel) : null;
    const quandoDia = b.dia === hoje ? 'hoje' : rotuloDia(b.dia).semana;
    return {
      chave: `${b.dia}|${b.hora}`,
      rotulo: String(b.hora).padStart(2, '0'),
      mostrarRotulo: i % 3 === 2 || i === 23,
      atual: i === 23,
      valor: b.valor,
      texto: b.valor != null ? comUnidade(b.valor, m) : null,
      altura: b.valor != null ? Math.max(0.02, b.valor / escala.topo) : 0,
      cor: nivel ? corDoNivel(nivel.id) : null,
      nivel,
      dica: b.c && {
        titulo: `${faixaHora(b.hora)} · ${quandoDia}`,
        nivel: nivel && `${nivel.icone} ${nivel.rotulo}`,
        linhas: [
          { rotulo: 'Temperatura', valor: `${num(b.c.temperatura.media)} °C` },
          { rotulo: 'Umidade', valor: `${num(b.c.umidade.media, 0)} %` },
          { rotulo: 'Índice', valor: num(b.c.indice.media, 2) },
        ],
        rodape: b.c.leituras < LEITURAS_POR_HORA
          ? `${b.c.leituras} de ${LEITURAS_POR_HORA} leituras${i === 23 ? ' (hora em andamento)' : ''}`
          : `${b.c.leituras} leituras`,
      },
    };
  });

  const ordenadas = barras.filter(b => b.valor != null).sort((a, b) => a.valor - b.valor);
  const destaque = b => b && { valor: b.texto, quando: b.dica.titulo };
  const presentes = new Set(barras.map(b => b.nivel?.id).filter(Boolean));

  return {
    estado: 'pronto',
    metrica: m,
    barras,
    ticks: escala.ticks.map(t => ({ valor: t, posicao: t / escala.topo, texto: num(t, t % 1 ? 1 : 0) })),
    maior: destaque(ordenadas.at(-1)),
    menor: destaque(ordenadas[0]),
    horasComDado: comDado.length,
    legenda: NIVEIS.filter(n => presentes.has(n.id)).map(n => ({ id: n.id, rotulo: n.rotulo, icone: n.icone, cor: corDoNivel(n.id) })),
    descricao: `${m.rotulo} média de cada hora nas últimas 24 h; ${comDado.length} de 24 horas com leitura.`,
  };
}
