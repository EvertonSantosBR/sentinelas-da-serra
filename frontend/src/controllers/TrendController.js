// Controller do grafico "Ultimas 24 horas": escolhe a metrica e monta o
// modelo a partir da resposta do mapa de calor (sem pedido extra a API).
import { useMemo, useState } from 'react';
import { criarModeloTendencia, METRICAS_TENDENCIA } from '../models/TrendModel.js';

export function useTrendController(mapa, agora) {
  const [metrica, setMetrica] = useState('temperatura');
  const { bruto, statusRede, erro, tentarDeNovo } = mapa;

  const modelo = useMemo(
    () => (bruto ? criarModeloTendencia(bruto, { metrica, agora }) : null),
    [bruto, metrica, agora],
  );

  let estado = statusRede;
  if (estado === 'pronto') estado = modelo.estado; // 'vazio' | 'pronto'
  if (estado === 'ocioso' || estado === 'acordando') estado = 'carregando';

  return {
    estado,
    modelo,
    erro,
    tentarDeNovo,
    metrica,
    metricas: Object.values(METRICAS_TENDENCIA).map(m => ({ valor: m.id, rotulo: m.rotulo })),
    setMetrica,
  };
}
