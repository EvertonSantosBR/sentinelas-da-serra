// Busca um recurso da API com: cancelamento ao trocar parametros,
// aviso de "servidor acordando" quando demora, atualizacao periodica
// silenciosa (mantem o dado antigo na tela) e "tentar de novo".
import { useCallback, useEffect, useRef, useState } from 'react';
import { AVISO_SERVIDOR_DORMINDO_MS } from '../config.js';

/**
 * @param {(signal: AbortSignal) => Promise<any>} buscar  null = nada a buscar ainda
 * @param {any[]} deps
 * @param {number} [intervaloMs]
 * @returns {{status:'ocioso'|'carregando'|'acordando'|'erro'|'pronto', dados:any, erro:any, atualizando:boolean, tentarDeNovo:()=>void}}
 */
export function useRecursoRemoto(buscar, deps, intervaloMs) {
  const [estado, setEstado] = useState({ status: 'ocioso', dados: null, erro: null, atualizando: false });
  const [tentativa, setTentativa] = useState(0);
  const buscarRef = useRef(buscar);
  buscarRef.current = buscar;

  useEffect(() => {
    if (!buscarRef.current) return undefined;
    let vivo = true;
    let controle = null;
    let relogioLento = null;

    const executar = async (silencioso) => {
      controle?.abort();
      controle = new AbortController();
      if (silencioso) {
        setEstado(e => ({ ...e, atualizando: true }));
      } else {
        setEstado({ status: 'carregando', dados: null, erro: null, atualizando: false });
        relogioLento = setTimeout(() => vivo && setEstado(e => (e.status === 'carregando' ? { ...e, status: 'acordando' } : e)), AVISO_SERVIDOR_DORMINDO_MS);
      }
      try {
        const dados = await buscarRef.current(controle.signal);
        if (vivo) setEstado({ status: 'pronto', dados, erro: null, atualizando: false });
      } catch (erro) {
        if (!vivo || erro?.name === 'AbortError') return;
        // falha numa atualizacao silenciosa nao apaga o que ja esta na tela
        setEstado(e => (silencioso && e.dados ? { ...e, atualizando: false } : { status: 'erro', dados: null, erro, atualizando: false }));
      } finally {
        clearTimeout(relogioLento);
      }
    };

    executar(false);
    const periodico = intervaloMs ? setInterval(() => executar(true), intervaloMs) : null;
    return () => {
      vivo = false;
      controle?.abort();
      clearTimeout(relogioLento);
      clearInterval(periodico);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tentativa, intervaloMs]);

  const tentarDeNovo = useCallback(() => setTentativa(t => t + 1), []);
  return { ...estado, tentarDeNovo };
}

// Relogio da interface: re-renderiza para atualizar "ha 3 min"
export function useAgora(intervaloMs = 30_000) {
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setAgora(new Date()), intervaloMs);
    return () => clearInterval(id);
  }, [intervaloMs]);
  return agora;
}

const MENSAGENS = {
  rede: 'Sem conexão com o servidor. Confira a internet e tente de novo.',
  tempo_esgotado: 'O servidor não respondeu a tempo.',
  servidor_fora: 'O servidor está fora do ar no momento. Tente de novo em instantes.',
  dispositivo_inexistente: 'Esta estação não está cadastrada.',
  banco_indisponivel: 'O banco de dados não respondeu. Tente em instantes.',
  rota_inexistente: 'A versão do servidor não tem este recurso.',
};

export const mensagemDeErro = erro => MENSAGENS[erro?.codigo] || erro?.message || 'Algo deu errado.';
