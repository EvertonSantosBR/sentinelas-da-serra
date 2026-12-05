// Configuracao lida do ambiente + cliente do Supabase.
// Unico arquivo que conhece variaveis de ambiente: o resto recebe tudo pronto.
import { createClient } from '@supabase/supabase-js';

export const FUSO = 'America/Sao_Paulo';
// o firmware envia uma leitura a cada 5 min -> 12 por hora completa
export const LEITURAS_POR_HORA = 12;

export function lerConfig(env = process.env) {
  const faltando = ['SUPABASE_URL', 'SUPABASE_KEY'].filter(k => !env[k]);
  if (faltando.length) {
    throw new Error(`Variaveis de ambiente ausentes: ${faltando.join(', ')}`);
  }
  return {
    supabaseUrl: env.SUPABASE_URL,
    supabaseKey: env.SUPABASE_KEY,
    porta: Number(env.PORT) || 3000,
    origens: (env.CORS_ORIGINS || 'http://localhost:5173')
      .split(',').map(s => s.trim()).filter(Boolean),
  };
}

export function criarClienteSupabase({ supabaseUrl, supabaseKey }) {
  return createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
