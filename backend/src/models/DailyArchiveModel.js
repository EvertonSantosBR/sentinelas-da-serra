// Acesso a dados do fechamento diario (tabelas resumo_diario e
// leituras_horarias + funcoes consolidar_dia / arquivar_dia).
// As funcoes que escrevem exigem a chave de arquivo (ARQUIVO_KEY).

const num = v => (v == null ? null : Number(v));

export class DailyArchiveModel {
  /** @param {import('@supabase/supabase-js').SupabaseClient} db */
  constructor(db, chaveArquivo = null) {
    this.db = db;
    this.chave = chaveArquivo;
  }

  exigirChave() {
    if (!this.chave) throw new Error('ARQUIVO_KEY nao definida: necessaria para consolidar/arquivar.');
  }

  /** Dias ja encerrados que ainda tem leituras de 5 min. */
  async diasAbertos() {
    const { data, error } = await this.db.rpc('dias_abertos');
    if (error) throw new Error(`dias_abertos: ${error.message}`);
    return data.map(d => ({ deviceId: d.device_id, dia: d.dia, leituras: d.leituras }));
  }

  async consolidar(deviceId, dia) {
    this.exigirChave();
    const { data, error } = await this.db.rpc('consolidar_dia', { p_chave: this.chave, p_device_id: deviceId, p_dia: dia });
    if (error) throw new Error(`consolidar_dia ${deviceId} ${dia}: ${error.message}`);
    return data;
  }

  /** Dias consolidados cujas leituras de 5 min ainda nao foram arquivadas. */
  async pendentesDeArquivo() {
    const { data, error } = await this.db
      .from('resumo_diario')
      .select('*')
      .is('arquivado_em', null)
      .order('dia');
    if (error) throw new Error(`resumo_diario: ${error.message}`);
    return data.map(normalizarResumo);
  }

  async horasDoDia(deviceId, dia) {
    const { data, error } = await this.db
      .from('leituras_horarias')
      .select('*')
      .eq('device_id', deviceId)
      .eq('dia', dia)
      .order('hora');
    if (error) throw new Error(`leituras_horarias: ${error.message}`);
    return data.map(h => ({
      hora: h.hora,
      leituras: h.leituras,
      temperatura: { media: num(h.temp_media), min: num(h.temp_min), max: num(h.temp_max) },
      umidade: { media: num(h.umid_media), min: num(h.umid_min), max: num(h.umid_max) },
      indice: { media: num(h.indice_medio), min: num(h.indice_min), max: num(h.indice_max) },
    }));
  }

  /** Todas as leituras validas do dia local (paginado de 1000 em 1000). */
  async leiturasDoDia(deviceId, dia) {
    // dia local em Sao Paulo (UTC-3, sem horario de verao desde 2019)
    const inicio = new Date(`${dia}T00:00:00-03:00`).toISOString();
    const fim = new Date(new Date(`${dia}T00:00:00-03:00`).getTime() + 86400e3).toISOString();
    const linhas = [];
    for (let de = 0; ; de += 1000) {
      const { data, error } = await this.db
        .from('leituras')
        .select('registrado_em, temperatura, umidade, rssi')
        .eq('device_id', deviceId)
        .eq('tipo', 'leitura')
        .gte('registrado_em', inicio)
        .lt('registrado_em', fim)
        .order('registrado_em')
        .range(de, de + 999);
      if (error) throw new Error(`leituras: ${error.message}`);
      linhas.push(...data.map(l => ({ registradoEm: l.registrado_em, temperatura: num(l.temperatura), umidade: num(l.umidade), rssi: num(l.rssi) })));
      if (data.length < 1000) break;
    }
    return linhas;
  }

  async nomeDoDispositivo(deviceId) {
    const { data } = await this.db.from('dispositivos').select('nome, localidade').eq('device_id', deviceId).maybeSingle();
    return data || { nome: deviceId, localidade: null };
  }

  async arquivar({ deviceId, dia, total, pdf, xlsx }) {
    this.exigirChave();
    const { data, error } = await this.db.rpc('arquivar_dia', {
      p_chave: this.chave, p_device_id: deviceId, p_dia: dia, p_total: total, p_pdf: pdf, p_xlsx: xlsx,
    });
    if (error) throw new Error(`arquivar_dia ${deviceId} ${dia}: ${error.message}`);
    return data;
  }

  /** Historico de dias fechados de um aparelho (para o painel). */
  async listarDias(deviceId, limite = 30) {
    const { data, error } = await this.db
      .from('resumo_diario')
      .select('*')
      .eq('device_id', deviceId)
      .order('dia', { ascending: false })
      .limit(limite);
    if (error) throw error;
    return data.map(normalizarResumo);
  }
}

export function normalizarResumo(r) {
  return {
    deviceId: r.device_id,
    dia: r.dia,
    leituras: r.leituras,
    horasComDados: r.horas_com_dados,
    temperatura: { media: num(r.temp_media), min: num(r.temp_min), max: num(r.temp_max), minEm: r.temp_min_em, maxEm: r.temp_max_em },
    umidade: { media: num(r.umid_media), min: num(r.umid_min), max: num(r.umid_max), minEm: r.umid_min_em },
    indice: { media: num(r.indice_medio), min: num(r.indice_min), minEm: r.indice_min_em },
    nivelPredominante: r.nivel_predominante,
    nivelPior: r.nivel_pior,
    horasPorNivel: r.horas_por_nivel || {},
    eventos: (r.eventos || []).map(e => ({ registradoEm: e.registrado_em, tipo: e.tipo, ssid: e.ssid })),
    arquivoPdf: r.arquivo_pdf,
    arquivoXlsx: r.arquivo_xlsx,
    arquivadoEm: r.arquivado_em,
  };
}
