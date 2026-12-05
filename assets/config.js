// Configuracao publica do painel.
// A publishable key pode ficar no navegador: o banco so permite LEITURA
// para ela (RLS) e a escrita exige a chave dos dispositivos.
export const SUPABASE_URL = 'https://tpgyuhjtakzgbukvrdmj.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_nLnr-ZBCAl6z009kuyzzEA_AgGrj5aD';

// Um dispositivo e considerado "no ar" se enviou algo nos ultimos N minutos
// (o firmware envia a cada 5 min).
export const MINUTOS_ONLINE = 12;
