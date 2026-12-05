// Acesso a dados da telemetria. Unica camada que fala com o Supabase.
// Devolve objetos simples (numeros como Number, datas como ISO) e erros
// tipados; regras de apresentacao ficam nos controllers e no frontend.
import { HttpError } from '../middleware/errors.js';

const num = v => (v == null ? null : Number(v));

const SINAIS = new Set([555.555, 666, 777, 999]);

export class DeviceTelemetryModel {
  /** @param {import('@supabase/supabase-js').SupabaseClient} db */
  constructor(db) {
    this.db = db;
  }

  async listarDispositivos() {
    const { data, error } = await this.db
      .from('ultima_leitura')
      .select('device_id, nome, localidade, latitude, longitude, visto_em, registrado_em, temperatura, umidade, indice, risco')
      .order('nome');
    if (error) throw falhaBanco('listar dispositivos', error);
    return data.map(d => ({
      deviceId: d.device_id,
      nome: d.nome,
      localidade: d.localidade,
      latitude: num(d.latitude),
      longitude: num(d.longitude),
      vistoEm: d.visto_em,
      ultimaLeitura: d.registrado_em
        ? {
            registradoEm: d.registrado_em,
            temperatura: num(d.temperatura),
            umidade: num(d.umidade),
            indice: num(d.indice),
            nivel: d.risco,
          }
        : null,
    }));
  }

  async buscarDispositivo(deviceId) {
    const lista = await this.listarDispositivos();
    return lista.find(d => d.deviceId === deviceId) || null;
  }

  /** Linhas agregadas por dia/hora local (funcao mapa_calor no banco). */
  async agregacaoHoraria(deviceId, dias) {
    const { data, error } = await this.db.rpc('mapa_calor', { p_device_id: deviceId, p_dias: dias });
    if (error) throw falhaBanco('agregar leituras por hora', error);
    return data.map(l => ({
      dia: l.dia,
      hora: Number(l.hora),
      leituras: Number(l.leituras),
      temperatura: { media: num(l.temp_media), min: num(l.temp_min), max: num(l.temp_max) },
      umidade: { media: num(l.umid_media), min: num(l.umid_min), max: num(l.umid_max) },
      indice: { media: num(l.indice_medio), min: num(l.indice_min), max: num(l.indice_max) },
    }));
  }

  /** Leituras validas das ultimas `horas` horas (no maximo 1000 linhas = 83 h a cada 5 min). */
  async leiturasRecentes(deviceId, horas = 24) {
    const desde = new Date(Date.now() - horas * 3600e3).toISOString();
    const { data, error } = await this.db
      .from('leituras')
      .select('registrado_em, temperatura, umidade, rssi')
      .eq('device_id', deviceId)
      .eq('tipo', 'leitura')
      .gte('registrado_em', desde)
      .order('registrado_em', { ascending: true })
      .limit(1000);
    if (error) throw falhaBanco('buscar leituras recentes', error);
    return data.map(l => ({
      registradoEm: l.registrado_em,
      temperatura: num(l.temperatura),
      umidade: num(l.umidade),
      rssi: num(l.rssi),
    }));
  }

  /** Eventos do aparelho (ativacao, falhas, watchdog), mais recentes primeiro. */
  async eventosRecentes(deviceId, limite = 6) {
    const { data, error } = await this.db
      .from('leituras')
      .select('registrado_em, tipo, ssid')
      .eq('device_id', deviceId)
      .neq('tipo', 'leitura')
      .order('registrado_em', { ascending: false })
      .limit(limite);
    if (error) throw falhaBanco('buscar eventos', error);
    return data.map(e => ({ registradoEm: e.registrado_em, tipo: e.tipo, ssid: e.ssid }));
  }

  /**
   * Grava uma leitura pela funcao registrar_leitura (SECURITY DEFINER),
   * que confere a chave do dispositivo e converte os sinais em eventos.
   */
  async registrarLeitura({ deviceId, chave, temperatura, umidade, ssid = null, rssi = null }) {
    const { data, error } = await this.db.rpc('registrar_leitura', {
      p_device_id: deviceId,
      p_chave: chave,
      p_temperatura: temperatura,
      p_umidade: umidade,
      p_ssid: ssid,
      p_rssi: rssi,
    });
    if (error) {
      if (error.code === '28000') throw new HttpError(401, 'chave_invalida', 'Chave do dispositivo inválida.');
      if (error.code === '23514') throw new HttpError(422, 'fora_da_faixa', 'Leitura fora da faixa aceita pelo banco.');
      throw falhaBanco('registrar leitura', error);
    }
    return data;
  }
}

export function ehSinal(temperatura) {
  return SINAIS.has(Math.round(temperatura * 1000) / 1000);
}

function falhaBanco(acao, error) {
  const e = new HttpError(502, 'banco_indisponivel', `Não foi possível ${acao} no banco de dados.`);
  e.causa = error;
  return e;
}
