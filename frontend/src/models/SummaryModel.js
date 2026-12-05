// Converte GET /api/devices/:id/summary no que a MetricSummaryView mostra.
// Cada medida so aparece se houver dado real: nada de cartao com "—".
import { nivelPorId, corDoNivel, posicaoMostrador } from './RiskModel.js';
import { num, comSinal, horaMinuto, tempoDesde } from './formato.js';

const EVENTOS = {
  ativacao:     { icone: '⌁', texto: s => `Conectou à rede ${s || 'Wi-Fi'}` },
  falha_sensor: { icone: '!', texto: () => 'Uma leitura do sensor falhou' },
  reset_sensor: { icone: '↻', texto: () => 'Sensor falhou 12 vezes seguidas; aparelho reiniciou' },
  watchdog:     { icone: '⟲', texto: () => 'Reiniciou depois de travar (watchdog)' },
};

function qualidadeSinal(rssi) {
  if (rssi == null) return null;
  if (rssi >= -60) return 'forte';
  if (rssi >= -70) return 'bom';
  if (rssi >= -80) return 'fraco';
  return 'muito fraco';
}

// extremo vindo de hora ja fechada (leituras de 5 min apagadas) so tem a hora
function quando(iso, porHora) {
  if (!porHora) return `às ${horaMinuto(iso)}`;
  const h = Number(horaMinuto(iso).slice(0, 2));
  return `entre ${String(h).padStart(2, '0')}h e ${String((h + 1) % 24).padStart(2, '0')}h`;
}

function tendenciaTexto(v, unidade) {
  if (v == null) return null;
  if (Math.abs(v) < 0.1) return 'estável na última hora';
  return `${comSinal(v)} ${unidade}/h na última hora`;
}

export function criarModeloResumo(resumo, agora = new Date()) {
  const { dispositivo, atual, ultimas24h: d24, eventos } = resumo;

  const status = {
    online: dispositivo.online,
    texto: `${dispositivo.online ? 'no ar' : 'fora do ar'} · ${tempoDesde(dispositivo.vistoEm, agora)}`,
  };

  if (!atual) {
    return { nome: dispositivo.nome, status, risco: null, medidas: [], pior24h: null, eventos: [] };
  }

  const nivel = nivelPorId(atual.nivel);
  const risco = {
    nivel,
    cor: corDoNivel(nivel.id),
    indice: num(atual.indice, 2),
    posicao: posicaoMostrador(atual.indice),
    leituraEm: horaMinuto(atual.registradoEm),
  };

  const medidas = [
    {
      id: 'temperatura', rotulo: 'Temperatura', valor: num(atual.temperatura), unidade: '°C',
      detalhe: tendenciaTexto(atual.tendencia?.temperatura, '°C'),
      faixa24h: d24.temperatura && `24 h: ${num(d24.temperatura.min)} a ${num(d24.temperatura.max)} °C`,
    },
    {
      id: 'umidade', rotulo: 'Umidade', valor: num(atual.umidade, 0), unidade: '%',
      detalhe: tendenciaTexto(atual.tendencia?.umidade, '%'),
      faixa24h: d24.umidade && `mínima 24 h: ${num(d24.umidade.min, 0)} % ${quando(d24.umidade.minEm, d24.umidade.minPorHora)}`,
    },
    atual.pontoOrvalho != null && {
      id: 'orvalho', rotulo: 'Ponto de orvalho', valor: num(atual.pontoOrvalho), unidade: '°C',
      detalhe: atual.temperatura - atual.pontoOrvalho > 15 ? 'ar muito seco: vegetação perde água' : `${num(atual.temperatura - atual.pontoOrvalho)} °C abaixo do ar`,
    },
    atual.sensacaoTermica != null && atual.sensacaoTermica !== atual.temperatura && {
      id: 'sensacao', rotulo: 'Sensação térmica', valor: num(atual.sensacaoTermica), unidade: '°C',
      detalhe: 'índice de calor (calor + umidade)',
    },
  ].filter(Boolean);

  const pior = d24.risco && nivelPorId(d24.risco.piorNivel);
  return {
    nome: dispositivo.nome,
    status,
    risco,
    medidas,
    sinal: atual.rssi != null ? `Wi-Fi ${qualidadeSinal(atual.rssi)} (${atual.rssi} dBm)` : null,
    cobertura24h: d24.leituras ? `${d24.leituras} leituras nas últimas 24 h (${Math.round(d24.cobertura * 100)} % do esperado)` : null,
    pior24h: pior && {
      nivel: pior,
      cor: corDoNivel(pior.id),
      texto: `Pior momento em 24 h: ${pior.rotulo.toLowerCase()} (índice ${num(d24.risco.piorIndice, 2)}) ${quando(d24.risco.piorEm, d24.risco.piorPorHora)}`,
    },
    eventos: eventos.map(e => ({
      chave: e.registradoEm + e.tipo,
      icone: EVENTOS[e.tipo]?.icone || '·',
      texto: EVENTOS[e.tipo]?.texto(e.ssid) || e.tipo,
      quando: tempoDesde(e.registradoEm, agora),
    })),
  };
}
