// Estado de interface das abas, guardado no endereco (#mapa, #energia...):
// da para compartilhar o link de uma aba, e voltar/avancar do navegador
// troca de aba. Hash desconhecido (ex.: #conteudo do "pular") e ignorado.
import { useCallback, useEffect, useState } from 'react';

export function useAbaAtiva(ids) {
  const chave = ids.join('|');
  const daHash = useCallback(() => {
    const h = decodeURIComponent(window.location.hash.slice(1));
    return ids.includes(h) ? h : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);

  const [aba, setAba] = useState(() => daHash() || ids[0]);

  useEffect(() => {
    const aoMudar = () => {
      const h = daHash();
      if (!h) return;
      setAba(h);
      // a barra e fixa: volta ao topo para a aba comecar do inicio
      if (window.scrollY > 0) window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', aoMudar);
    return () => window.removeEventListener('hashchange', aoMudar);
  }, [daHash]);

  const abrir = useCallback(id => {
    if (window.location.hash === `#${id}`) setAba(id);
    else window.location.hash = id;
  }, []);

  return [aba, abrir];
}
