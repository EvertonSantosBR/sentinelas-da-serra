// POST /api/telemetry  (chamado pelo ESP32)
// Corpo: { device_id, chave, temperatura, umidade, ssid?, rssi? }
// Os sinais 555.555 / 666 / 777 / 999 passam adiante e o banco os
// converte em eventos; leituras comuns precisam estar na faixa do sensor.
import { HttpError } from '../middleware/errors.js';
import { ehSinal } from '../models/DeviceTelemetryModel.js';
import { lerDeviceId } from './validacao.js';

export function criarTelemetryController(model) {
  return {
    async registrar(req, res) {
      const entrada = validarTelemetria(req.body);
      const resultado = await model.registrarLeitura(entrada);
      res.status(201).json(resultado);
    },
  };
}

export function validarTelemetria(corpo) {
  if (!corpo || typeof corpo !== 'object') {
    throw new HttpError(400, 'corpo_invalido', 'Envie um JSON com device_id, chave, temperatura e umidade.');
  }
  const deviceId = lerDeviceId(corpo.device_id);

  const chave = corpo.chave;
  if (typeof chave !== 'string' || chave.length < 16 || chave.length > 128) {
    throw new HttpError(401, 'chave_invalida', 'Chave do dispositivo ausente ou malformada.');
  }

  const temperatura = Number(corpo.temperatura);
  const umidade = Number(corpo.umidade);
  if (!Number.isFinite(temperatura) || !Number.isFinite(umidade)) {
    throw new HttpError(422, 'leitura_invalida', 'temperatura e umidade devem ser números.');
  }
  if (!ehSinal(temperatura)) {
    if (temperatura < -40 || temperatura > 80) throw new HttpError(422, 'fora_da_faixa', 'Temperatura fora da faixa do DHT22 (-40 a 80 °C).');
    if (umidade < 0 || umidade > 100) throw new HttpError(422, 'fora_da_faixa', 'Umidade fora da faixa (0 a 100 %).');
  }

  let ssid = null;
  if (corpo.ssid != null) {
    if (typeof corpo.ssid !== 'string' || corpo.ssid.length > 32) throw new HttpError(422, 'ssid_invalido', 'SSID deve ter até 32 caracteres.');
    ssid = corpo.ssid;
  }
  let rssi = null;
  if (corpo.rssi != null) {
    rssi = Number(corpo.rssi);
    if (!Number.isInteger(rssi) || rssi < -127 || rssi > 0) throw new HttpError(422, 'rssi_invalido', 'RSSI deve ser inteiro entre -127 e 0.');
  }
  return { deviceId, chave, temperatura, umidade, ssid, rssi };
}
