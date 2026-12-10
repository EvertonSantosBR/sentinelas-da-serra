// Aba Estacoes: um cartao por ESP32, com a ultima leitura e o risco.
// "Abrir painel" escolhe a estacao e volta para a visao geral dela.
import { Icone } from './parts/Icone.jsx';

export function StationsView({ modelo, onAbrir }) {
  if (!modelo) return null;
  return (
    <section className="cartao estacoes" aria-labelledby="t-estacoes">
      <header className="cartao-cabeca">
        <div className="titulo-com-icone">
          <span className="kpi-icone kpi-estacoes"><Icone nome="pino" /></span>
          <div>
            <h2 className="cartao-titulo" id="t-estacoes">Todas as estações</h2>
            <p className="cartao-sub">{modelo.resumo}</p>
          </div>
        </div>
      </header>

      <ul className="estacoes-grade">
        {modelo.estacoes.map(e => (
          <li key={e.deviceId}>
            <article className={`estacao-card${e.atual ? ' atual' : ''}`} aria-labelledby={`est-${e.deviceId}`}>
              <div className="estacao-topo">
                <div>
                  <h3 id={`est-${e.deviceId}`}>{e.nome}</h3>
                  <p className="estacao-mac">{e.localidade || e.deviceId}</p>
                </div>
                <span className={`pilula-status ${e.online ? 'no-ar' : 'fora'}`}>
                  <span className="led" aria-hidden="true" />{e.online ? 'No ar' : 'Fora do ar'}
                </span>
              </div>

              <dl className="estacao-medidas">
                <div>
                  <dt>Temperatura</dt>
                  <dd>{e.temperatura ?? '—'}<span>°C</span></dd>
                </div>
                <div>
                  <dt>Umidade</dt>
                  <dd>{e.umidade ?? '—'}<span>%</span></dd>
                </div>
              </dl>

              {e.risco ? (
                <p className="estacao-risco" style={{ '--cor-nivel': e.risco.cor }}>
                  <span className="estacao-risco-icone" aria-hidden="true">{e.risco.icone}</span>
                  Risco <b>{e.risco.rotulo}</b>
                  <span className="estacao-indice">índice {e.risco.indice}</span>
                </p>
              ) : (
                <p className="estacao-risco vazio">Sem leitura de risco ainda</p>
              )}

              <p className="estacao-rodape">{e.sinal} · {e.leituraEm}</p>

              {e.atual ? (
                <span className="estacao-atual">Estação aberta no painel</span>
              ) : (
                <a className="botao" href="#visao-geral" onClick={() => onAbrir(e.deviceId)}>
                  Abrir painel desta estação
                </a>
              )}
            </article>
          </li>
        ))}
      </ul>

      <p className="nota">
        Para adicionar uma estação, grave o mesmo firmware em outro ESP32 e configure o Wi-Fi pelo portal
        <b> ESP32-Setup</b>. Ela aparece aqui sozinha na primeira leitura, com o nome “Sentinela” e o final do MAC.
      </p>
    </section>
  );
}
