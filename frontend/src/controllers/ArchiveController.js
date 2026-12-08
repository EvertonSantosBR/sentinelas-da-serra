// Controller do arquivo diario: busca os dias fechados da estacao e
// controla quantos aparecem (7 de inicio, ate 30 ao expandir).
import { useMemo, useState } from 'react';
import { buscarDiasFechados } from '../services/telemetryService.js';
import { criarModeloArquivo } from '../models/ArchiveModel.js';
import { useRecursoRemoto, mensagemDeErro } from './useRecursoRemoto.js';

const VISIVEIS = 7;
const LIMITE = 30;

export function useArchiveController(deviceId) {
  const [expandido, setExpandido] = useState(false);
  // os dias so mudam no fechamento da madrugada: sem atualizacao periodica
  const recurso = useRecursoRemoto(
    deviceId ? signal => buscarDiasFechados(deviceId, LIMITE, { signal }) : null,
    [deviceId],
  );
  const modelo = useMemo(() => (recurso.dados ? criarModeloArquivo(recurso.dados) : null), [recurso.dados]);

  let estado = recurso.status;
  if (estado === 'pronto') estado = modelo.estado;
  if (estado === 'ocioso' || estado === 'acordando') estado = 'carregando';

  const todos = modelo?.dias || [];
  return {
    estado,
    dias: expandido ? todos : todos.slice(0, VISIVEIS),
    restantes: expandido ? 0 : Math.max(0, todos.length - VISIVEIS),
    expandir: () => setExpandido(true),
    erro: recurso.erro && mensagemDeErro(recurso.erro),
    tentarDeNovo: recurso.tentarDeNovo,
    bruto: recurso.dados, // reaproveitado pelo painel de energia
  };
}
