import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

export const MODO_DEMO = new URLSearchParams(location.search).has('demo');

const sb = MODO_DEMO ? null : createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: false },
});

export async function listarDispositivos() {
  if (MODO_DEMO) return demo().dispositivos;
  const { data, error } = await sb.from('ultima_leitura').select('*').order('nome');
  if (error) throw error;
  return data;
}

export async function buscarLeituras(deviceId, horas) {
  if (MODO_DEMO) {
    const corte = Date.now() - horas * 3600e3;
    return demo().leituras.filter(l => l.device_id === deviceId && +new Date(l.registrado_em) >= corte);
  }
  const desde = new Date(Date.now() - horas * 3600e3).toISOString();
  const linhas = [];
  // pagina de 1000 em 1000 (limite padrao da API)
  for (let de = 0; ; de += 1000) {
    const { data, error } = await sb.from('leituras')
      .select('registrado_em,tipo,temperatura,umidade,ssid,rssi,device_id')
      .eq('device_id', deviceId)
      .gte('registrado_em', desde)
      .order('registrado_em', { ascending: true })
      .range(de, de + 999);
    if (error) throw error;
    linhas.push(...data);
    if (data.length < 1000) break;
  }
  return linhas.map(l => ({
    ...l,
    temperatura: l.temperatura == null ? null : Number(l.temperatura),
    umidade: l.umidade == null ? null : Number(l.umidade),
  }));
}

export function ouvirNovasLeituras(aoChegar) {
  if (MODO_DEMO) return () => {};
  const canal = sb.channel('leituras-ao-vivo')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'leituras' }, p => aoChegar(p.new))
    .subscribe();
  return () => sb.removeChannel(canal);
}

// ---------------------------------------------------------------
// Dados sinteticos para ?demo (so para ver o layout sem placa ligada)
// ---------------------------------------------------------------
let cacheDemo = null;
function demo() {
  if (cacheDemo) return cacheDemo;
  const agora = Date.now();
  const disp = [
    { device_id: 'B8:BB:11:5A:45:4C', nome: 'Sentinela 454C', localidade: 'Demonstração · Mirante' },
    { device_id: 'B8:BB:11:00:12:7E', nome: 'Sentinela 127E', localidade: 'Demonstração · Vale' },
  ];
  const leituras = [];
  disp.forEach((d, k) => {
    for (let m = 7 * 24 * 60; m >= 0; m -= 5) {
      const t0 = agora - m * 60e3;
      const hora = new Date(t0).getHours() + new Date(t0).getMinutes() / 60;
      const dia = Math.sin(((hora - 9) / 24) * Math.PI * 2);
      const ruido = Math.sin(m / 37 + k) * 0.6 + Math.sin(m / 11) * 0.3;
      const secura = (7 * 24 * 60 - m) / (7 * 24 * 60);
      const temperatura = 22 + k * 1.5 + dia * 7 + secura * 3 + ruido;
      const umidade = Math.max(12, Math.min(98, 62 - dia * 24 - secura * 16 - ruido * 3));
      leituras.push({
        device_id: d.device_id, registrado_em: new Date(t0).toISOString(), tipo: 'leitura',
        temperatura: Math.round(temperatura * 10) / 10, umidade: Math.round(umidade * 10) / 10,
      });
    }
  });
  leituras.push({ device_id: disp[0].device_id, registrado_em: new Date(agora - 50 * 3600e3).toISOString(), tipo: 'ativacao', ssid: 'CasaDaSerra_2.4G' });
  leituras.push({ device_id: disp[0].device_id, registrado_em: new Date(agora - 20 * 3600e3).toISOString(), tipo: 'falha_sensor' });
  leituras.push({ device_id: disp[0].device_id, registrado_em: new Date(agora - 6 * 3600e3).toISOString(), tipo: 'watchdog' });
  leituras.sort((a, b) => a.registrado_em.localeCompare(b.registrado_em));
  disp.forEach(d => {
    const ult = leituras.filter(l => l.device_id === d.device_id && l.tipo === 'leitura').at(-1);
    Object.assign(d, { visto_em: ult.registrado_em, registrado_em: ult.registrado_em, temperatura: ult.temperatura, umidade: ult.umidade });
  });
  cacheDemo = { dispositivos: disp, leituras };
  return cacheDemo;
}
