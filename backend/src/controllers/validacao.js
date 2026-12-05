// Validacoes de entrada compartilhadas pelos controllers.
import { HttpError } from '../middleware/errors.js';

const MAC = /^[0-9A-F]{2}(:[0-9A-F]{2}){5}$/;

export function lerDeviceId(valor) {
  const id = typeof valor === 'string' ? valor.trim().toUpperCase() : '';
  if (!MAC.test(id)) {
    throw new HttpError(400, 'device_invalido', 'Informe o dispositivo pelo MAC, ex.: B8:BB:11:5A:45:4C.');
  }
  return id;
}
