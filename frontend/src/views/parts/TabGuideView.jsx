// Explicacao de cada aba. Comeca fechada: so uma faixa fina "Como ler
// esta aba". Aberta, mostra o resumo e o "como ler" em cartoes. A escolha
// vale para todas as abas e fica guardada no navegador.
import { useId, useState } from 'react';
import { Icone } from './Icone.jsx';

const CHAVE = 'sentinelas.guia';

function lerAberto() {
  try { return localStorage.getItem(CHAVE) === 'aberto'; } catch { return false; }
}

export function TabGuideView({ guia, icone }) {
  const [aberto, setAberto] = useState(lerAberto);
  const id = useId();
  const alternar = () => {
    setAberto(a => {
      try { localStorage.setItem(CHAVE, a ? 'fechado' : 'aberto'); } catch { /* modo privado */ }
      return !a;
    });
  };

  if (!aberto) {
    return (
      <button type="button" className="guia-faixa" aria-expanded="false" onClick={alternar}>
        <span className="guia-faixa-icone" aria-hidden="true">?</span>
        <span>Como ler esta aba</span>
        <span className="guia-faixa-dica">{guia.titulo}</span>
        <span className="guia-faixa-seta" aria-hidden="true">▾</span>
      </button>
    );
  }

  return (
    <section className="cartao guia" aria-labelledby={`${id}-t`}>
      <div className="guia-topo">
        <span className="kpi-icone guia-icone"><Icone nome={icone} /></span>
        <div className="guia-texto">
          <h2 className="cartao-titulo" id={`${id}-t`}>{guia.titulo}</h2>
          <p className="guia-resumo">{guia.resumo}</p>
        </div>
        <button type="button" className="botao-texto guia-alternar" aria-expanded="true" onClick={alternar}>
          Esconder explicação
        </button>
      </div>
      <ol className="guia-itens">
        {guia.itens.map((item, i) => (
          <li key={item.titulo}>
            <span className="guia-numero" aria-hidden="true">{i + 1}</span>
            <h3>{item.titulo}</h3>
            <p>{item.texto}</p>
          </li>
        ))}
      </ol>
      {guia.fonte && <p className="guia-fonte">{guia.fonte}</p>}
    </section>
  );
}
