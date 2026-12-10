// Modelo da aba Estacoes: todas as estacoes lado a lado, a partir da lista
// GET /api/devices (cada uma com a ultima leitura valida e o "no ar").
import { NIVEIS, nivelPorId, corDoNivel } from './RiskModel.js';
import { num, tempoDesde, horaMinuto } from './formato.js';

// mais grave primeiro: quem precisa de atencao aparece no topo
const GRAVIDADE = Object.fromEntries(NIVEIS.map((n, i) => [n.id, i]));

export function criarModeloEstacoes(dispositivos = [], deviceIdAtual = null, agora = new Date()) {
  const estacoes = dispositivos.map(d => {
    const l = d.ultimaLeitura;
    const nivel = l?.nivel ? nivelPorId(l.nivel) : null;
    return {
      deviceId: d.deviceId,
      nome: d.nome,
      localidade: d.localidade || null,
      atual: d.deviceId === deviceIdAtual,
      online: Boolean(d.online),
      sinal: `Último sinal ${tempoDesde(d.vistoEm, agora)}`,
      temperatura: l ? num(l.temperatura) : null,
      umidade: l ? num(l.umidade, 0) : null,
      leituraEm: l ? `leitura das ${horaMinuto(l.registradoEm)}` : 'ainda sem leitura válida',
      risco: nivel && { id: nivel.id, rotulo: nivel.rotulo, icone: nivel.icone, cor: corDoNivel(nivel.id), indice: num(l.indice, 2) },
      gravidade: nivel ? GRAVIDADE[nivel.id] : -1,
    };
  });

  // no ar antes de fora do ar; dentro de cada grupo, maior risco primeiro
  estacoes.sort((a, b) => (b.online - a.online) || (b.gravidade - a.gravidade) || a.nome.localeCompare(b.nome, 'pt-BR'));

  const noAr = estacoes.filter(e => e.online).length;
  return {
    estacoes,
    total: estacoes.length,
    noAr,
    foraDoAr: estacoes.length - noAr,
    resumo: estacoes.length === 1
      ? '1 estação cadastrada'
      : `${estacoes.length} estações · ${noAr} no ar${estacoes.length - noAr ? ` · ${estacoes.length - noAr} fora do ar` : ''}`,
  };
}
