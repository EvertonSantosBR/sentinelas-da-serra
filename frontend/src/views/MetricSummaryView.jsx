// Resumo da estacao: placa de risco (mostrador + nivel + conselho) e as
// medidas atuais com contexto de 24 h. So recebe o modelo pronto.
import { RiskDial } from './parts/RiskDial.jsx';
import { StateMessage } from './parts/StateMessage.jsx';

export function MetricSummaryView({ status, modelo, erro, onTentarDeNovo }) {
  if (status === 'erro') {
    return (
      <section className="cartao largo">
        <StateMessage tipo="erro" titulo="Não foi possível carregar a leitura atual" acao={{ rotulo: 'Tentar de novo', onClick: onTentarDeNovo }}>
          {erro}
        </StateMessage>
      </section>
    );
  }

  if (!modelo) return <ResumoEsqueleto acordando={status === 'acordando'} />;

  if (!modelo.risco) {
    return (
      <section className="cartao largo">
        <StateMessage tipo="vazio" titulo={`${modelo.nome} ainda não enviou leitura válida`}>
          Assim que o sensor medir temperatura e umidade, o risco aparece aqui.
        </StateMessage>
      </section>
    );
  }

  const { risco, medidas } = modelo;
  return (
    <>
      <section className="cartao placa-risco" aria-labelledby="t-risco" style={{ '--cor-nivel': risco.cor }}>
        <div className="placa-cabeca">
          <h2 className="rotulo" id="t-risco">Risco de incêndio agora</h2>
          <span className="rotulo destaque-local">{modelo.nome}</span>
        </div>
        <RiskDial posicao={risco.posicao} rotulo={`Risco ${risco.nivel.rotulo}, índice ${risco.indice}`} />
        <div className="veredito">
          <p className="nivel"><span className="icone" aria-hidden="true">{risco.nivel.icone}</span>{risco.nivel.rotulo}</p>
          <span className="faixa" aria-hidden="true" />
          <p className="conselho">{risco.nivel.conselho}</p>
        </div>
        <p className="indice">Índice de Angström <b>{risco.indice}</b> · leitura das {risco.leituraEm}</p>
        {modelo.pior24h && (
          <p className="pior24h" style={{ '--c': modelo.pior24h.cor }}>
            <span aria-hidden="true">{modelo.pior24h.nivel.icone}</span> {modelo.pior24h.texto}
          </p>
        )}
      </section>

      <section className="medidas" aria-label="Medidas atuais">
        {medidas.map(m => (
          <div className="cartao medida" key={m.id}>
            <h3 className="rotulo">{m.rotulo}</h3>
            <p className="valor">{m.valor}<span>{m.unidade}</span></p>
            {m.detalhe && <p className="extra">{m.detalhe}</p>}
            {m.faixa24h && <p className="extra">{m.faixa24h}</p>}
          </div>
        ))}
        {(modelo.sinal || modelo.cobertura24h) && (
          <p className="rodape-medidas">
            {[modelo.sinal, modelo.cobertura24h].filter(Boolean).join(' · ')}
          </p>
        )}
      </section>
    </>
  );
}

function ResumoEsqueleto({ acordando }) {
  return (
    <>
      <section className="cartao placa-risco esqueleto-bloco" aria-busy="true" aria-label="Carregando leitura atual">
        <div className="esq esq-linha" style={{ width: '40%' }} />
        <div className="esq esq-arco" />
        <div className="esq esq-linha" style={{ width: '55%', margin: '0 auto' }} />
        {acordando && <p className="indice">Acordando o servidor… no plano gratuito isso leva até 1 minuto.</p>}
      </section>
      <section className="medidas" aria-hidden="true">
        {[0, 1, 2, 3].map(i => (
          <div className="cartao medida" key={i}>
            <div className="esq esq-linha" style={{ width: '50%' }} />
            <div className="esq esq-numero" />
          </div>
        ))}
      </section>
    </>
  );
}
