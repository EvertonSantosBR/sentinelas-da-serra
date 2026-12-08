// Mapa de calor dia x hora com leituras reais da estacao.
// Recebe tudo do HeatmapViewController; o unico estado local e de interface
// (celula apontada/fixada e tabela aberta), que nao pertence ao dominio.
import { useLayoutEffect, useRef, useState } from 'react';
import { SegmentedControl } from './parts/SegmentedControl.jsx';
import { StateMessage } from './parts/StateMessage.jsx';

const HORAS_ROTULADAS = new Set([0, 3, 6, 9, 12, 15, 18, 21]);

export function DeviceHeatmapView(props) {
  const { estado, modelo, erro, atualizando, tentarDeNovo, nomeEstacao,
    metrica, metricas, setMetrica, dias, periodos, setDias } = props;

  return (
    <section className="cartao mapa" aria-labelledby="t-mapa" aria-busy={estado === 'carregando' || estado === 'acordando'}>
      <header className="cartao-cabeca mapa-cabeca">
        <div>
          <h2 className="cartao-titulo" id="t-mapa">Mapa de calor horário</h2>
          <p className="cartao-sub">
            {modelo ? modelo.metrica.titulo : 'Cada quadrado é uma hora de leituras reais da estação'}
            {atualizando && <span className="atualizando"> · atualizando…</span>}
          </p>
        </div>
        <div className="mapa-controles">
          <SegmentedControl rotulo="Métrica" opcoes={metricas} valor={metrica} onChange={setMetrica} />
          <SegmentedControl rotulo="Período" opcoes={periodos} valor={dias} onChange={setDias} />
        </div>
      </header>

      {(estado === 'carregando' || estado === 'acordando') && <GradeEsqueleto dias={dias} acordando={estado === 'acordando'} />}

      {estado === 'erro' && (
        <StateMessage tipo="erro" titulo="Não foi possível carregar o mapa de calor" acao={{ rotulo: 'Tentar de novo', onClick: tentarDeNovo }}>
          {erro}
        </StateMessage>
      )}

      {estado === 'vazio' && (
        <StateMessage tipo="vazio" titulo={`Nenhuma leitura nos últimos ${dias} dias`}>
          {nomeEstacao || 'A estação'} não enviou temperatura e umidade nesse período. Confira a energia e o Wi-Fi do aparelho.
        </StateMessage>
      )}

      {(estado === 'insuficiente' || estado === 'pronto') && <MapaComDados modelo={modelo} />}
    </section>
  );
}

function MapaComDados({ modelo }) {
  const [ativa, setAtiva] = useState(null);   // chave "dia|hora" apontada
  const [fixada, setFixada] = useState(false); // tocada/clicada: nao some ao sair
  const [tabela, setTabela] = useState(false);
  const embrulho = useRef(null);
  const [posDica, setPosDica] = useState(null);

  const celulaPorChave = new Map(modelo.linhas.flatMap(l => l.celulas.map(c => [c.chave, c])));
  const celulaAtiva = ativa ? celulaPorChave.get(ativa) : null;

  // posiciona a dica sobre a celula, sem sair do cartao
  useLayoutEffect(() => {
    if (!celulaAtiva?.dica || !embrulho.current) { setPosDica(null); return; }
    const alvo = embrulho.current.querySelector(`[data-chave="${ativa}"]`);
    if (!alvo) return;
    const caixa = embrulho.current.getBoundingClientRect();
    const r = alvo.getBoundingClientRect();
    const x = r.left - caixa.left + r.width / 2;
    const acima = r.top - caixa.top > 150;
    setPosDica({
      left: Math.min(Math.max(x, 110), caixa.width - 110),
      top: acima ? r.top - caixa.top - 8 : r.bottom - caixa.top + 8,
      acima,
    });
  }, [ativa, celulaAtiva]);

  const chaveDoEvento = ev => ev.target.closest?.('[data-chave]')?.dataset.chave || null;
  const apontar = ev => {
    if (fixada) return;
    const chave = chaveDoEvento(ev);
    if (chave && celulaPorChave.get(chave)?.dica) setAtiva(chave);
  };
  const clicar = ev => {
    const chave = chaveDoEvento(ev);
    if (!chave || !celulaPorChave.get(chave)?.dica) return;
    if (fixada && chave === ativa) { setFixada(false); setAtiva(null); return; }
    setAtiva(chave);
    setFixada(true);
  };
  const sair = () => { if (!fixada) setAtiva(null); };

  // teclado: setas percorrem a grade, Esc fecha
  const teclar = ev => {
    const passos = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] };
    if (ev.key === 'Escape') { setAtiva(null); setFixada(false); return; }
    if (!passos[ev.key]) return;
    ev.preventDefault();
    // sem celula ativa, comeca pela hora em destaque (sempre tem dado)
    if (!ativa) { setAtiva(modelo.destaque.chave); setFixada(true); return; }
    const [dl, dh] = passos[ev.key];
    const [dia, hora] = ativa.split('|');
    const li = Math.min(modelo.linhas.length - 1, Math.max(0, modelo.linhas.findIndex(l => l.dia === dia) + dl));
    const hi = Math.min(23, Math.max(0, Number(hora) + dh));
    setAtiva(modelo.linhas[li].celulas[hi].chave);
    setFixada(true);
  };

  return (
    <>
      {modelo.estado === 'insuficiente' && (
        <div className="aviso-dados" role="status">
          <b>Dados insuficientes para comparar padrões.</b> {modelo.suficiencia.texto}. O mapa se completa sozinho a cada leitura (uma a cada 5 min).
        </div>
      )}

      <div className="mapa-meta">
        <span>{modelo.cobertura.texto}</span>
        <span>{modelo.cobertura.leituras}</span>
        {modelo.destaque && (
          <button type="button" className="destaque" onClick={() => { setAtiva(modelo.destaque.chave); setFixada(true); }}>
            {modelo.destaque.rotulo}: <b>{modelo.destaque.valor}</b> · {modelo.destaque.quando}
          </button>
        )}
      </div>

      <div className="mapa-embrulho" ref={embrulho}>
        <div
          className="grade"
          role="grid"
          tabIndex={0}
          aria-label={`${modelo.metrica.titulo}. Use as setas para percorrer as horas.`}
          aria-describedby="mapa-leitor"
          onPointerMove={apontar}
          onPointerLeave={sair}
          onClick={clicar}
          onKeyDown={teclar}
        >
          <div className="grade-linha grade-horas" role="row" aria-hidden="true">
            <span className="grade-dia" />
            {Array.from({ length: 24 }, (_, h) => (
              <span key={h} className="grade-hora">{HORAS_ROTULADAS.has(h) ? String(h).padStart(2, '0') : ''}</span>
            ))}
          </div>
          {modelo.linhas.map(l => (
            <div className="grade-linha" role="row" key={l.dia}>
              <span className={`grade-dia${l.ehHoje ? ' hoje' : ''}`} role="rowheader">
                {l.ehHoje ? 'hoje' : l.semana} <b>{l.numero}</b>
              </span>
              {l.celulas.map(c => (
                <span
                  key={c.chave}
                  role="gridcell"
                  data-chave={c.chave}
                  className={`celula ${c.tipo}${c.incompleta ? ' incompleta' : ''}${c.chave === ativa ? ' ativa' : ''}`}
                  style={c.cor ? { '--c': c.cor } : undefined}
                  aria-label={c.dica ? `${c.dica.titulo}: ${c.dica.principal}` : undefined}
                />
              ))}
            </div>
          ))}
        </div>

        {celulaAtiva?.dica && posDica && (
          <div className={`dica-mapa${posDica.acima ? '' : ' abaixo'}`} style={{ left: posDica.left, top: posDica.top }} role="tooltip">
            <p className="dica-titulo">{celulaAtiva.dica.titulo}</p>
            <p className="dica-principal">{celulaAtiva.dica.principal}</p>
            {celulaAtiva.dica.linhas.length > 0 && (
              <dl>
                {celulaAtiva.dica.linhas.map(li => (
                  <div key={li.rotulo}><dt>{li.rotulo}</dt><dd>{li.valor} <small>{li.faixa}</small></dd></div>
                ))}
              </dl>
            )}
            {celulaAtiva.dica.rodape && <p className="dica-rodape">{celulaAtiva.dica.rodape}</p>}
          </div>
        )}
        <p id="mapa-leitor" className="so-leitor" aria-live="polite">
          {celulaAtiva?.dica ? `${celulaAtiva.dica.titulo}. ${celulaAtiva.dica.principal}. ${celulaAtiva.dica.rodape}` : ''}
        </p>
      </div>

      <Legenda modelo={modelo} />

      <div className="mapa-rodape">
        <button type="button" className="botao-texto" aria-expanded={tabela} onClick={() => setTabela(t => !t)}>
          {tabela ? 'Esconder tabela' : 'Ver como tabela'}
        </button>
        <details className="metodo">
          <summary>Como o índice é calculado</summary>
          <p>
            Índice de Angström: <code>I = U/20 + (27 − T)/10</code>, com umidade relativa U (%) e temperatura T (°C).
            Quanto mais quente e seco o ar, menor o índice e maior a chance de um foco virar incêndio.
            É um indicador da condição do ar: não substitui os alertas da Defesa Civil e do INPE.
          </p>
        </details>
      </div>
      {tabela && <TabelaHoras modelo={modelo} />}
    </>
  );
}

function Legenda({ modelo }) {
  return (
    <div className="legenda" aria-label="Legenda">
      <ul className="legenda-escala">
        {modelo.legenda.map(i => (
          <li key={i.chave}>
            <span className="amostra" style={{ '--c': i.cor }} aria-hidden="true">{i.icone}</span>
            <span>{i.rotulo}{i.detalhe && <small> {i.detalhe}</small>}</span>
          </li>
        ))}
      </ul>
      <ul className="legenda-extra">
        <li><span className="amostra vazio" aria-hidden="true" />sem leitura</li>
        {modelo.temIncompletas && <li><span className="amostra incompleta" style={{ '--c': 'var(--cinza)' }} aria-hidden="true" />hora com menos de 6 leituras</li>}
      </ul>
    </div>
  );
}

function TabelaHoras({ modelo }) {
  const linhas = modelo.linhas.flatMap(l => l.celulas.filter(c => c.tipo === 'dado'));
  return (
    <div className="tabela-rolagem">
      <table>
        <thead><tr><th>Quando</th><th>Leitura</th><th>Temperatura</th><th>Umidade</th><th>Amostras</th></tr></thead>
        <tbody>
          {linhas.map(c => (
            <tr key={c.chave}>
              <td>{c.dica.titulo}</td>
              <td>{c.dica.principal}</td>
              <td>{c.dica.linhas[0].valor}</td>
              <td>{c.dica.linhas[1].valor}</td>
              <td>{c.dica.rodape}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function GradeEsqueleto({ dias, acordando }) {
  return (
    <div className="mapa-esqueleto">
      <div className="grade" aria-hidden="true">
        {Array.from({ length: Math.min(dias, 14) }, (_, i) => (
          <div className="grade-linha" key={i}>
            <span className="grade-dia"><span className="esq esq-linha" /></span>
            {Array.from({ length: 24 }, (_, h) => <span key={h} className="celula esq" />)}
          </div>
        ))}
      </div>
      <p className="mapa-carregando" role="status">
        {acordando
          ? 'Acordando o servidor. No plano gratuito ele dorme após 15 min sem uso e leva até 1 minuto para voltar.'
          : 'Carregando leituras de hora em hora…'}
      </p>
    </div>
  );
}
