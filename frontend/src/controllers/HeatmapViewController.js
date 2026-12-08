// Controller do mapa de calor: escolhe metrica e periodo, busca a grade
// na API e entrega o modelo de apresentacao + o estado da view.
import { useMemo, useState } from 'react';
import { buscarMapaDeCalor } from '../services/telemetryService.js';
import { criarModeloMapa, METRICAS } from '../models/HeatmapModel.js';
import { ATUALIZAR_MAPA_MS } from '../config.js';
import { useRecursoRemoto, mensagemDeErro } from './useRecursoRemoto.js';

export const PERIODOS = [7, 14, 30];

export function useHeatmapController(deviceId, agora) {
  const [metrica, setMetrica] = useState('risco');
  const [dias, setDias] = useState(14);

  const recurso = useRecursoRemoto(
    deviceId ? signal => buscarMapaDeCalor(deviceId, dias, { signal }) : null,
    [deviceId, dias],
    ATUALIZAR_MAPA_MS,
  );

  const modelo = useMemo(
    () => (recurso.dados ? criarModeloMapa(recurso.dados, { metrica, agora }) : null),
    [recurso.dados, metrica, agora],
  );

  // estado da view: rede primeiro, depois o que os dados permitem mostrar
  let estado = recurso.status;
  if (estado === 'pronto') estado = modelo.estado; // 'vazio' | 'insuficiente' | 'pronto'
  if (estado === 'ocioso') estado = 'carregando';

  return {
    estado,
    modelo,
    erro: recurso.erro && mensagemDeErro(recurso.erro),
    atualizando: recurso.atualizando,
    tentarDeNovo: recurso.tentarDeNovo,
    nomeEstacao: recurso.dados?.dispositivo?.nome,
    bruto: recurso.dados,        // reaproveitado pelo grafico de 24 h
    statusRede: recurso.status,
    metrica,
    metricas: Object.values(METRICAS).map(m => ({ valor: m.id, rotulo: m.rotulo })),
    setMetrica,
    dias,
    periodos: PERIODOS.map(p => ({ valor: p, rotulo: `${p} dias` })),
    setDias,
  };
}
