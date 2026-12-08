// Cartoes alimentados pelo resumo da estacao (GET /devices/:id/summary):
//   KpiTilesView      - fileira de indicadores (temperatura, umidade...)
//   RiskCardView      - medidor de risco de incendio agora
//   StationStatusView - saude da estacao (no ar, cobertura, Wi-Fi)
// Todos recebem o modelo pronto do SummaryModel; nada de regra aqui.
import { RiskDial } from './parts/RiskDial.jsx';
import { StateMessage } from './parts/StateMessage.jsx';
import { Icone } from './parts/Icone.jsx';
import { NIVEIS, corDoNivel } from '../models/RiskModel.js';

const carregando = status => status === 'carregando' || status === 'acordando' || status === 'ocioso';

// ---------------------------------------------------------------- KPIs
export function KpiTilesView({ status, modelo, erro, onTentarDeNovo }) {
  if (status === 'erro') {
    return (
      <section className="cartao kpis-erro">
        <StateMessage tipo="erro" titulo="Não foi possível carregar a leitura atual" acao={{ rotulo: 'Tentar de novo', onClick: onTentarDeNovo }}>
          {erro}
        </StateMessage>
      </section>
    );
  }
  if (!modelo) {
    return (
      <section className="kpis" aria-busy="true" aria-label="Carregando medidas atuais">
        {[0, 1, 2, 3].map(i => (
          <div className="cartao kpi" key={i}>
            <span className="kpi-icone esq" />
            <div className="esq esq-numero" />
            <div className="esq esq-linha" style={{ width: '60%' }} />
          </div>
        ))}
      </section>
    );
  }
  if (!modelo.medidas.length) {
    return (
      <section className="cartao">
        <StateMessage tipo="vazio" titulo={`${modelo.nome} ainda não enviou leitura válida`}>
          Assim que o sensor medir temperatura e umidade, as medidas aparecem aqui.
        </StateMessage>
      </section>
    );
  }
  return (
    <section className="kpis" aria-label="Medidas atuais">
      {modelo.medidas.map(m => (
        <article className="cartao kpi" key={m.id}>
          <div className="kpi-topo">
            <span className={`kpi-icone kpi-${m.id}`}><Icone nome={m.icone} /></span>
            {m.tendencia && (
              <span className={`chip-tendencia ${m.tendencia.direcao}`} title="variação na última hora">
                <span aria-hidden="true">{m.tendencia.direcao === 'sobe' ? '↑' : m.tendencia.direcao === 'desce' ? '↓' : '→'}</span>
                {m.tendencia.texto}
              </span>
            )}
          </div>
          <p className="kpi-valor">{m.valor}<span>{m.unidade}</span></p>
          <h3 className="kpi-rotulo">{m.rotulo}</h3>
          <p className="kpi-extra">{m.faixa24h || m.detalhe}</p>
        </article>
      ))}
    </section>
  );
}

// ---------------------------------------------------------------- risco
export function RiskCardView({ status, modelo }) {
  if (status === 'erro' || (modelo && !modelo.risco)) return null;
  if (!modelo) {
    return (
      <section className="cartao risco" aria-busy="true" aria-label="Carregando risco atual">
        <div className="esq esq-linha" style={{ width: '45%' }} />
        <div className="esq esq-arco" />
        {status === 'acordando' && <p className="nota">Acordando o servidor… no plano gratuito isso leva até 1 minuto.</p>}
      </section>
    );
  }
  const { risco } = modelo;
  return (
    <section className="cartao risco" aria-labelledby="t-risco" style={{ '--cor-nivel': risco.cor }}>
      <header className="cartao-cabeca">
        <div>
          <h2 className="cartao-titulo" id="t-risco">Risco de incêndio</h2>
          <p className="cartao-sub">agora · leitura das {risco.leituraEm}</p>
        </div>
        <a className="botao-icone" href="#mapa" aria-label="Ver o mapa de calor"><Icone nome="seta" tamanho={18} /></a>
      </header>

      <div className="medidor-caixa">
        <RiskDial posicao={risco.posicao} rotulo={`Risco ${risco.nivel.rotulo}, índice ${risco.indice}`} />
        <div className="medidor-centro">
          <span className="chip-nivel" style={{ '--cor': risco.cor }}>
            <span aria-hidden="true">{risco.nivel.icone}</span>índice {risco.indice}
          </span>
          <p className="medidor-nivel">{risco.nivel.rotulo}</p>
        </div>
      </div>

      <p className="risco-conselho">{risco.nivel.conselho}</p>

      <ol className="escala-niveis" aria-label="Escala de risco">
        {NIVEIS.map(n => (
          <li key={n.id} className={n.id === risco.nivel.id ? 'atual' : undefined} style={{ '--cor': corDoNivel(n.id) }}>
            <span aria-hidden="true" className="escala-marca" />
            {n.rotulo}
          </li>
        ))}
      </ol>

      {modelo.pior24h && (
        <p className="risco-pior" style={{ '--cor': modelo.pior24h.cor }}>
          <span aria-hidden="true">{modelo.pior24h.nivel.icone}</span> {modelo.pior24h.texto}
        </p>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- estacao
export function StationStatusView({ status, modelo }) {
  if (!modelo) {
    if (!carregando(status)) return null;
    return (
      <section className="cartao estacao" aria-busy="true" aria-label="Carregando status da estação">
        <div className="esq esq-linha" style={{ width: '50%' }} />
        <div className="esq esq-linha" style={{ width: '100%', height: 14, marginTop: 18 }} />
      </section>
    );
  }
  const e = modelo.estacao;
  const pct = Math.round(e.cobertura * 100);
  return (
    <section className="cartao estacao" aria-labelledby="t-estacao">
      <header className="cartao-cabeca">
        <div>
          <h2 className="cartao-titulo" id="t-estacao">Status da estação</h2>
          <p className={`estado-linha ${e.online ? 'ok' : 'fora'}`}>
            <span className="led" aria-hidden="true" />{e.online ? 'No ar' : 'Fora do ar'} · {e.visto}
          </p>
        </div>
        <a className="botao-icone" href="#diario" aria-label="Ver o diário da estação"><Icone nome="seta" tamanho={18} /></a>
      </header>

      <div className="cobertura">
        <div className="cobertura-rotulos">
          <span>Leituras nas últimas 24 h</span>
          <b>{pct} %</b>
        </div>
        <div
          className="barra-progresso" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}
          aria-label="Cobertura das leituras nas últimas 24 horas"
        >
          <span style={{ width: `${Math.min(100, pct)}%` }} />
        </div>
        <p className="nota">{e.coberturaTexto}</p>
      </div>

      <dl className="estacao-dados">
        {e.sinal && (
          <div>
            <dt>Wi-Fi</dt>
            <dd><SinalWifi barras={e.sinal.barras} /> {e.sinal.texto}</dd>
          </div>
        )}
        <div>
          <dt>Envio</dt>
          <dd>uma leitura a cada 5 min</dd>
        </div>
        {e.localidade && (
          <div>
            <dt>Local</dt>
            <dd>{e.localidade}</dd>
          </div>
        )}
      </dl>
    </section>
  );
}

function SinalWifi({ barras }) {
  return (
    <svg className="sinal" viewBox="0 0 20 14" width="20" height="14" aria-hidden="true">
      {[0, 1, 2, 3].map(i => (
        <rect key={i} x={i * 5} y={10 - i * 3.3} width="3.4" height={4 + i * 3.3} rx="1"
          fill={i < barras ? 'currentColor' : 'var(--trilho)'} />
      ))}
    </svg>
  );
}
