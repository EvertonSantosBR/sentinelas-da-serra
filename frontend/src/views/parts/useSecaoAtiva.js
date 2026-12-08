// Estado de interface da navegacao: qual secao esta na tela agora.
// A ativa e a ultima cujo topo ja passou de 40 % da altura da janela;
// no fim da pagina, a ultima secao (ela nunca chega nessa linha).
import { useEffect, useState } from 'react';

export function useSecaoAtiva(ids) {
  const [ativa, setAtiva] = useState(ids[0]);
  const chave = ids.join('|');

  useEffect(() => {
    let quadro = 0;
    const calcular = () => {
      quadro = 0;
      const doc = document.documentElement;
      if (doc.scrollTop > 0 && doc.scrollTop + window.innerHeight >= doc.scrollHeight - 4) {
        setAtiva(ids[ids.length - 1]);
        return;
      }
      const linha = window.innerHeight * 0.4;
      let atual = ids[0];
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= linha) atual = id;
      }
      setAtiva(atual);
    };
    const agendar = () => { if (!quadro) quadro = requestAnimationFrame(calcular); };
    calcular();
    window.addEventListener('scroll', agendar, { passive: true });
    window.addEventListener('resize', agendar);
    return () => {
      cancelAnimationFrame(quadro);
      window.removeEventListener('scroll', agendar);
      window.removeEventListener('resize', agendar);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);

  return [ativa, setAtiva];
}
