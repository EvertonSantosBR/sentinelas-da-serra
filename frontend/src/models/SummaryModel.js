// Converte GET /api/devices/:id/summary no que os cartoes do resumo (SummaryCards) mostram.
// Cada medida so aparece se houver dado real: nada de cartao com "—".
import { nivelPorId, corDoNivel, posicaoMostrador } from './RiskModel.js';
import { num, comSinal, horaMinuto, tempoDesde } from './formato.js';

const EVENTOS = {
  ativacao:     { icone: '⌁', simbolo: 'wifi',     categoria: 'Rede',     tom: 'info',    texto: s => `Conectou à rede ${s || 'Wi-Fi'}` },
  falha_sensor: { icone: '!', simbolo: 'alerta',   categoria: 'Sensor',   tom: 'aviso',   texto: () => 'Uma leitura do sensor falhou' },
  reset_sensor: { icone: '↻', simbolo: 'reinicio', categoria: 'Reinício', tom: 'critico', texto: () => 'Sensor falhou 12 vezes seguidas; aparelho reiniciou' },
  watchdog:     { icone: '⟲', simbolo: 'reinicio', categoria: 'Travou',   tom: 'critico', texto: () => 'Reiniciou depois de travar (watchdog)' },
};

// barras de sinal (0 a 4) para o icone de Wi-Fi
function barrasSinal(rssi) {
  if (rssi == null) return 0;
  return rssi >= -60 ? 4 : rssi >= -70 ? 3 : rssi >= -80 ? 2 : 1;
}

// chip de tendencia da ultima hora: texto + direcao (sobe/desce/estavel)
function chipTendencia(v, unidade, casas = 1) {
  if (v == null) return null;
  if (Math.abs(v) < 0.1) return { texto: 'estável', direcao: 'estavel' };
  return { texto: `${comSinal(v, casas)} ${unidade}/h`, direcao: v > 0 ? 'sobe' : 'desce' };
}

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

  const estacao = {
    online: dispositivo.online,
    visto: tempoDesde(dispositivo.vistoEm, agora),
    leituras24h: d24?.leituras ?? 0,
    cobertura: d24?.cobertura ?? 0,
    coberturaTexto: d24?.leituras ? `${d24.leituras} de 288 leituras esperadas` : 'nenhuma leitura nas últimas 24 h',
    sinal: atual?.rssi != null ? { texto: `${qualidadeSinal(atual.rssi)} · ${atual.rssi} dBm`, barras: barrasSinal(atual.rssi) } : null,
    localidade: dispositivo.localidade || null,
  };

  if (!atual) {
    return { nome: dispositivo.nome, status, estacao, risco: null, medidas: [], pior24h: null, eventos: [] };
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
      id: 'temperatura', rotulo: 'Temperatura', icone: 'termometro', valor: num(atual.temperatura), unidade: '°C',
      tendencia: chipTendencia(atual.tendencia?.temperatura, '°C'),
      detalhe: tendenciaTexto(atual.tendencia?.temperatura, '°C'),
      faixa24h: d24.temperatura && `24 h: ${num(d24.temperatura.min)} a ${num(d24.temperatura.max)} °C`,
    },
    {
      id: 'umidade', rotulo: 'Umidade', icone: 'gota', valor: num(atual.umidade, 0), unidade: '%',
      tendencia: chipTendencia(atual.tendencia?.umidade, '%'),
      detalhe: tendenciaTexto(atual.tendencia?.umidade, '%'),
      faixa24h: d24.umidade && `mínima 24 h: ${num(d24.umidade.min, 0)} % ${quando(d24.umidade.minEm, d24.umidade.minPorHora)}`,
    },
    atual.pontoOrvalho != null && {
      id: 'orvalho', rotulo: 'Ponto de orvalho', icone: 'orvalho', valor: num(atual.pontoOrvalho), unidade: '°C',
      detalhe: atual.temperatura - atual.pontoOrvalho > 15 ? 'ar muito seco: vegetação perde água' : `${num(atual.temperatura - atual.pontoOrvalho)} °C abaixo do ar`,
    },
    atual.sensacaoTermica != null && atual.sensacaoTermica !== atual.temperatura && {
      id: 'sensacao', rotulo: 'Sensação térmica', icone: 'chama', valor: num(atual.sensacaoTermica), unidade: '°C',
      detalhe: 'índice de calor (calor + umidade)',
    },
  ].filter(Boolean);

  const pior = d24.risco && nivelPorId(d24.risco.piorNivel);
  return {
    nome: dispositivo.nome,
    status,
    estacao,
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
      simbolo: EVENTOS[e.tipo]?.simbolo || 'alerta',
      categoria: EVENTOS[e.tipo]?.categoria || 'Evento',
      tom: EVENTOS[e.tipo]?.tom || 'info',
      hora: horaMinuto(e.registradoEm),
      texto: EVENTOS[e.tipo]?.texto(e.ssid) || e.tipo,
      quando: tempoDesde(e.registradoEm, agora),
    })),
  };
}
