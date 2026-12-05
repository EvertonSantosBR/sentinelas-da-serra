// Cliente HTTP da API. Converte qualquer falha em ApiError com um codigo
// estavel, que os controllers traduzem para estados da interface.
import { API_URL } from '../config.js';

export class ApiError extends Error {
  constructor(codigo, mensagem, status = 0) {
    super(mensagem);
    this.codigo = codigo;
    this.status = status;
  }
}

export async function pedirJson(caminho, { signal, timeoutMs = 75_000 } = {}) {
  const tempo = AbortSignal.timeout(timeoutMs);
  const sinal = signal ? AbortSignal.any([signal, tempo]) : tempo;
  let resposta;
  try {
    resposta = await fetch(`${API_URL}${caminho}`, { signal: sinal, headers: { Accept: 'application/json' } });
  } catch (e) {
    if (signal?.aborted) throw e; // cancelado por quem pediu: nao e erro de UI
    if (tempo.aborted) throw new ApiError('tempo_esgotado', 'O servidor demorou demais para responder.');
    throw new ApiError('rede', 'Sem conexão com o servidor.');
  }
  let corpo = null;
  try { corpo = await resposta.json(); } catch { /* corpo vazio ou nao-JSON */ }
  if (!resposta.ok) {
    // 5xx sem corpo da API = proxy/hospedagem respondendo no lugar dela
    if (!corpo?.erro && resposta.status >= 500) {
      throw new ApiError('servidor_fora', 'O servidor está fora do ar no momento.', resposta.status);
    }
    throw new ApiError(
      corpo?.erro?.codigo || 'http_' + resposta.status,
      corpo?.erro?.mensagem || `Falha ${resposta.status} ao falar com o servidor.`,
      resposta.status,
    );
  }
  return corpo;
}
