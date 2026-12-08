// Explicacao no topo de cada aba: resumo sempre visivel e "como ler" em
// cartoes. Quem ja conhece pode esconder os detalhes; a escolha vale para
// todas as abas e fica guardada no navegador.
import { useId, useState } from 'react';
import { Icone } from './Icone.jsx';

const CHAVE = 'sentinelas.guia';

function lerAberto() {
  try { return localStorage.getItem(CHAVE) !== 'fechado'; } catch { return true; }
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

  return (
    <section className="cartao guia" aria-labelledby={`${id}-t`}>
      <div className="guia-topo">
        <span className="kpi-icone guia-icone"><Icone nome={icone} /></span>
        <div className="guia-texto">
          <h2 className="cartao-titulo" id={`${id}-t`}>{guia.titulo}</h2>
          <p className="guia-resumo">{guia.resumo}</p>
        </div>
        <button type="button" className="botao-texto guia-alternar" aria-expanded={aberto} aria-controls={`${id}-c`} onClick={alternar}>
          {aberto ? 'Esconder explicação' : 'Como ler'}
        </button>
      </div>
      {aberto && (
        <div id={`${id}-c`}>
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
        </div>
      )}
    </section>
  );
}
