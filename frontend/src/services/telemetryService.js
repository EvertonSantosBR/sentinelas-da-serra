// Endpoints da API usados pelo painel (uma funcao por recurso).
import { pedirJson } from './apiClient.js';

export const listarDispositivos = (op) =>
  pedirJson('/api/devices', op).then(r => r.dispositivos);

export const buscarResumo = (deviceId, op) =>
  pedirJson(`/api/devices/${encodeURIComponent(deviceId)}/summary`, op);

export const buscarDiasFechados = (deviceId, limite, op) =>
  pedirJson(`/api/devices/${encodeURIComponent(deviceId)}/days?limite=${limite}`, op);

export const buscarMapaDeCalor = (deviceId, dias, op) =>
  pedirJson(`/api/heatmap?device=${encodeURIComponent(deviceId)}&dias=${dias}`, op);
