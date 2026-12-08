// Grafico de barras "Ultimas 24 horas": uma barra por hora (media), cor do
// nivel de risco da hora. Passar o mouse/tocar/usar as setas mostra a dica.
// Estado local so de interface (barra ativa e tabela aberta).
import { useState } from 'react';
import { SegmentedControl } from './parts/SegmentedControl.jsx';
import { StateMessage } from './parts/StateMessage.jsx';

export function TrendChartView({ estado, modelo, erro, tentarDeNovo, metrica, metricas, setMetrica }) {
  return (
    <section className="cartao tendencia" aria-labelledby="t-tendencia" aria-busy={estado === 'carregando'}>
      <header className="cartao-cabeca">
        <div>
          <h2 className="cartao-titulo" id="t-tendencia">Últimas 24 horas</h2>
          <p className="cartao-sub">Média de cada hora · a cor mostra o nível de risco</p>
        </div>
        <SegmentedControl rotulo="Métrica do gráfico" opcoes={metricas} valor={metrica} onChange={setMetrica} />
      </header>

      {estado === 'carregando' && <GraficoEsqueleto />}
      {estado === 'erro' && (
        <StateMessage tipo="erro" titulo="Não foi possível carregar as últimas horas" acao={{ rotulo: 'Tentar de novo', onClick: tentarDeNovo }}>
          {erro}
        </StateMessage>
      )}
      {estado === 'vazio' && (
        <StateMessage tipo="vazio" titulo="Nenhuma leitura nas últimas 24 horas">
          Confira a energia e o Wi-Fi da estação. O gráfico volta sozinho com a próxima leitura.
        </StateMessage>
      )}
      {estado === 'pronto' && <Grafico modelo={modelo} />}
    </section>
  );
}

function Grafico({ modelo }) {
  const [ativa, setAtiva] = useState(null);
  const [tabela, setTabela] = useState(false);
  const { barras, metrica } = modelo;
  const barraAtiva = ativa != null ? barras[ativa] : null;

  const indiceDoEvento = ev => {
    const i = ev.target.closest?.('[data-i]')?.dataset.i;
    return i == null ? null : Number(i);
  };
  const teclar = ev => {
    if (ev.key === 'Escape') { setAtiva(null); return; }
    const passo = { ArrowLeft: -1, ArrowRight: 1, Home: -99, End: 99 }[ev.key];
    if (passo == null) return;
    ev.preventDefault();
    const base = ativa ?? barras.length - 1;
    setAtiva(Math.min(barras.length - 1, Math.max(0, base + passo)));
  };

  return (
    <>
      <div className="destaques">
        <div>
          <span className="destaque-rotulo">Maior {metrica.rotulo.toLowerCase()}</span>
          <p className="destaque-valor">{modelo.maior.valor}</p>
          <span className="destaque-quando">{modelo.maior.quando}</span>
        </div>
        <div>
          <span className="destaque-rotulo">Menor {metrica.rotulo.toLowerCase()}</span>
          <p className="destaque-valor">{modelo.menor.valor}</p>
          <span className="destaque-quando">{modelo.menor.quando}</span>
        </div>
        <div>
          <span className="destaque-rotulo">Horas com leitura</span>
          <p className="destaque-valor">{modelo.horasComDado}<small> / 24</small></p>
          {metrica.nota && <span className="destaque-quando">{metrica.nota}</span>}
        </div>
      </div>

      <div className="grafico">
        <div className="grafico-eixo" aria-hidden="true">
          {modelo.ticks.map(t => (
            <span key={t.valor} style={{ bottom: `${t.posicao * 100}%` }}>{t.texto}</span>
          ))}
        </div>
        <div
          className="grafico-area"
          role="group"
          tabIndex={0}
          aria-label={`${modelo.descricao} Use as setas para percorrer as horas.`}
          onPointerMove={ev => { const i = indiceDoEvento(ev); if (i != null && barras[i].valor != null) setAtiva(i); }}
          onPointerLeave={() => setAtiva(null)}
          onKeyDown={teclar}
          onBlur={() => setAtiva(null)}
        >
          {modelo.ticks.map(t => <span key={t.valor} className="grafico-linha" style={{ bottom: `calc(24px + ${t.posicao} * var(--alt-grafico))` }} aria-hidden="true" />)}
          <div className="colunas">
            {barras.map((b, i) => (
              <div key={b.chave} data-i={i} className={`coluna${i === ativa ? ' ativa' : ''}${b.atual ? ' atual' : ''}`}>
                {b.valor != null
                  ? <span className="barra-hora" style={{ height: `${b.altura * 100}%`, '--cor': b.cor }} />
                  : <span className="barra-hora vazia" title="sem leitura" />}
                <span className="coluna-rotulo" aria-hidden="true">{b.mostrarRotulo ? b.rotulo : ''}</span>
              </div>
            ))}
          </div>

          {barraAtiva?.dica && (
            <div
              className={`dica${ativa > 17 ? ' a-esquerda' : ativa < 4 ? ' a-direita' : ''}`}
              style={{ left: `${((ativa + 0.5) / barras.length) * 100}%`, bottom: `calc(34px + ${barraAtiva.altura} * var(--alt-grafico))` }}
              role="tooltip"
            >
              <p className="dica-titulo">{barraAtiva.dica.titulo}</p>
              <p className="dica-principal">{barraAtiva.texto}{barraAtiva.dica.nivel && <span> · {barraAtiva.dica.nivel}</span>}</p>
              <dl>
                {barraAtiva.dica.linhas.map(l => <div key={l.rotulo}><dt>{l.rotulo}</dt><dd>{l.valor}</dd></div>)}
              </dl>
              <p className="dica-rodape">{barraAtiva.dica.rodape}</p>
            </div>
          )}
        </div>
        <p className="so-leitor" aria-live="polite">
          {barraAtiva?.dica ? `${barraAtiva.dica.titulo}: ${barraAtiva.texto}, ${barraAtiva.dica.nivel || ''}` : ''}
        </p>
      </div>

      <div className="grafico-rodape">
        <ul className="legenda-niveis" aria-label="Legenda das cores">
          {modelo.legenda.map(l => (
            <li key={l.id}><span className="amostra" style={{ '--c': l.cor }} aria-hidden="true" />{l.rotulo}</li>
          ))}
          {modelo.horasComDado < 24 && <li className="sem"><span className="amostra vazia" aria-hidden="true" />sem leitura</li>}
        </ul>
        <button type="button" className="botao-texto" aria-expanded={tabela} onClick={() => setTabela(t => !t)}>
          {tabela ? 'Esconder tabela' : 'Ver como tabela'}
        </button>
      </div>

      {tabela && (
        <div className="tabela-rolagem">
          <table>
            <thead><tr><th>Hora</th><th>Nível</th><th>Temperatura</th><th>Umidade</th><th>Índice</th><th>Leituras</th></tr></thead>
            <tbody>
              {barras.filter(b => b.dica).reverse().map(b => (
                <tr key={b.chave}>
                  <td>{b.dica.titulo}</td>
                  <td>{b.dica.nivel}</td>
                  {b.dica.linhas.map(l => <td key={l.rotulo}>{l.valor}</td>)}
                  <td>{b.dica.rodape}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function GraficoEsqueleto() {
  return (
    <div className="grafico grafico-esqueleto" aria-hidden="true">
      <div className="colunas">
        {Array.from({ length: 24 }, (_, i) => (
          <div className="coluna" key={i}><span className="barra-hora esq" style={{ height: `${30 + ((i * 37) % 50)}%` }} /></div>
        ))}
      </div>
    </div>
  );
}
