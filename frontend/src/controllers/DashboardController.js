// Controller do painel: lista de estacoes, estacao escolhida (guardada na
// URL como ?estacao=MAC para dar para compartilhar) e resumo atualizado.
import { useCallback, useMemo, useState } from 'react';
import { listarDispositivos, buscarResumo } from '../services/telemetryService.js';
import { criarModeloResumo } from '../models/SummaryModel.js';
import { criarModeloEstacoes } from '../models/StationsModel.js';
import { ATUALIZAR_RESUMO_MS } from '../config.js';
import { useRecursoRemoto, useAgora, mensagemDeErro } from './useRecursoRemoto.js';

function estacaoDaUrl() {
  return new URLSearchParams(window.location.search).get('estacao')?.toUpperCase() || null;
}

export function useDashboardController() {
  const agora = useAgora();
  const [escolhida, setEscolhida] = useState(estacaoDaUrl);

  const dispositivos = useRecursoRemoto(signal => listarDispositivos({ signal }), [], ATUALIZAR_RESUMO_MS);
  const lista = dispositivos.dados || [];
  const deviceId = lista.some(d => d.deviceId === escolhida) ? escolhida : lista[0]?.deviceId || null;

  const resumo = useRecursoRemoto(
    deviceId ? signal => buscarResumo(deviceId, { signal }) : null,
    [deviceId],
    ATUALIZAR_RESUMO_MS,
  );

  const todas = useMemo(() => criarModeloEstacoes(lista, deviceId, agora), [lista, deviceId, agora]);
  const modelo = useMemo(() => (resumo.dados ? criarModeloResumo(resumo.dados, agora) : null), [resumo.dados, agora]);

  const selecionar = useCallback(id => {
    setEscolhida(id);
    const url = new URL(window.location.href);
    url.searchParams.set('estacao', id);
    window.history.replaceState(null, '', url);
  }, []);

  // estado unico do topo da pagina: a lista vem antes de tudo
  const statusGeral = dispositivos.status === 'pronto' && !lista.length ? 'sem_estacoes' : dispositivos.status;

  return {
    agora,
    statusGeral,
    erroGeral: dispositivos.erro && mensagemDeErro(dispositivos.erro),
    tentarDeNovoGeral: dispositivos.tentarDeNovo,
    estacoes: lista.map(d => ({ deviceId: d.deviceId, nome: d.nome, online: d.online })),
    deviceId,
    selecionar,
    todas,
    resumo: {
      status: resumo.status,
      modelo,
      erro: resumo.erro && mensagemDeErro(resumo.erro),
      tentarDeNovo: resumo.tentarDeNovo,
      leituras24h: resumo.dados?.ultimas24h?.leituras ?? null,
    },
  };
}
