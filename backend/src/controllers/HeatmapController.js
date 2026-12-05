// GET /api/heatmap?device=AA:BB:CC:DD:EE:FF&dias=14
// Valida a entrada, pede a agregacao ao model e devolve a grade pronta.
import { HttpError } from '../middleware/errors.js';
import { montarMapaDeCalor } from '../models/HeatmapGrid.js';
import { FUSO, LEITURAS_POR_HORA } from '../config/database.js';
import { lerDeviceId } from './validacao.js';

export const DIAS_PADRAO = 14;
export const DIAS_MAX = 31;

export function criarHeatmapController(model, relogio = () => new Date()) {
  return {
    async obter(req, res) {
      const deviceId = lerDeviceId(req.query.device);
      const dias = lerDias(req.query.dias);

      const dispositivo = await model.buscarDispositivo(deviceId);
      if (!dispositivo) throw new HttpError(404, 'dispositivo_inexistente', 'Dispositivo não encontrado.');

      const linhas = await model.agregacaoHoraria(deviceId, dias);
      const mapa = montarMapaDeCalor(linhas, {
        dias,
        agora: relogio(),
        fuso: FUSO,
        leiturasPorHora: LEITURAS_POR_HORA,
      });

      res.set('Cache-Control', 'public, max-age=60');
      res.json({ dispositivo: { deviceId, nome: dispositivo.nome }, ...mapa });
    },
  };
}

function lerDias(valor) {
  if (valor == null || valor === '') return DIAS_PADRAO;
  const n = Number(valor);
  if (!Number.isInteger(n) || n < 1 || n > DIAS_MAX) {
    throw new HttpError(400, 'dias_invalido', `"dias" deve ser um inteiro de 1 a ${DIAS_MAX}.`);
  }
  return n;
}
