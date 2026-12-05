// Mapa de rotas -> controllers. Nenhuma regra aqui, so a ligacao.
import { Router } from 'express';
import { criarHeatmapController } from '../controllers/HeatmapController.js';
import { criarTelemetryController } from '../controllers/TelemetryController.js';
import { criarDeviceController } from '../controllers/DeviceController.js';

export function telemetryRoutes(model, relogio) {
  const heatmap = criarHeatmapController(model, relogio);
  const telemetria = criarTelemetryController(model);
  const dispositivos = criarDeviceController(model, relogio);

  const r = Router();
  r.get('/heatmap', heatmap.obter);
  r.post('/telemetry', telemetria.registrar);
  r.get('/devices', dispositivos.listar);
  r.get('/devices/:deviceId/summary', dispositivos.resumo);
  r.get('/devices/:deviceId/days', dispositivos.diasFechados);
  return r;
}
