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

  /**
   * Horas ja fechadas (tabela leituras_horarias) que comecam em `desde` ou
   * depois. Cobrem o trecho das ultimas 24 h cujas leituras de 5 min ja
   * foram apagadas pelo fechamento diario.
   */
  async horasArquivadas(deviceId, desde) {
    // dia local (UTC-3) de `desde`; o filtro fino por hora e feito abaixo
    const diaLocal = new Date(desde.getTime() - 3 * 3600e3).toISOString().slice(0, 10);
    const { data, error } = await this.db
      .from('leituras_horarias')
      .select('dia, hora, leituras, temp_min, temp_max, umid_min, umid_max, indice_min')
      .eq('device_id', deviceId)
      .gte('dia', diaLocal)
      .order('dia')
      .order('hora');
    if (error) throw falhaBanco('buscar horas arquivadas', error);
    return data
      .map(h => ({
        inicio: new Date(`${h.dia}T${String(h.hora).padStart(2, '0')}:00:00-03:00`).toISOString(),
        leituras: Number(h.leituras),
        temperatura: { min: num(h.temp_min), max: num(h.temp_max) },
        umidade: { min: num(h.umid_min), max: num(h.umid_max) },
        indice: { min: num(h.indice_min) },
      }))
      .filter(h => Date.parse(h.inicio) >= desde.getTime());
  }

  /** Dias fechados (tabela resumo_diario), mais recentes primeiro. */
  async diasFechados(deviceId, limite = 30) {
    const { data, error } = await this.db
      .from('resumo_diario')
      .select('dia, leituras, horas_com_dados, temp_min, temp_max, umid_min, indice_min, indice_min_em, nivel_predominante, nivel_pior, horas_por_nivel, arquivo_pdf, arquivo_xlsx, arquivado_em')
      .eq('device_id', deviceId)
      .order('dia', { ascending: false })
      .limit(limite);
    if (error) throw falhaBanco('buscar dias fechados', error);
    return data.map(d => ({
      dia: d.dia,
      leituras: Number(d.leituras),
      horasComDados: Number(d.horas_com_dados),
      temperatura: { min: num(d.temp_min), max: num(d.temp_max) },
      umidade: { min: num(d.umid_min) },
      indice: { min: num(d.indice_min), minEm: d.indice_min_em },
      nivelPredominante: d.nivel_predominante,
      nivelPior: d.nivel_pior,
      horasPorNivel: d.horas_por_nivel || {},
      arquivos: d.arquivado_em ? { pdf: d.arquivo_pdf, xlsx: d.arquivo_xlsx } : null,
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
