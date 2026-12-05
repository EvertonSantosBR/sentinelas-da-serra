// Endereco da API. Vazio = mesmo dominio (proxy do Vite em desenvolvimento).
// No build de producao o GitHub Actions define VITE_API_URL com o endereco do Render.
export const API_URL = (import.meta.env?.VITE_API_URL || '').replace(/\/$/, '');

export const ATUALIZAR_RESUMO_MS = 60_000;      // leitura nova chega a cada 5 min
export const ATUALIZAR_MAPA_MS = 5 * 60_000;
export const AVISO_SERVIDOR_DORMINDO_MS = 4_000; // plano gratuito do Render "dorme"
