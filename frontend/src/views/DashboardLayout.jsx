// Esqueleto da pagina. Nao busca dados: so organiza os cartoes em abas.
//
//   barra superior  marca · abas (uma por assunto) · estacao · status
//   titulo          "Boa tarde" (ou o nome da aba) + estacao e data
//   aba ativa       explicacao da aba + cartoes daquele assunto
//
// A aba fica no endereco (#mapa, #energia...), entao o link de uma aba
// pode ser compartilhado e o voltar do navegador funciona.
import { BrandMark } from './parts/BrandMark.jsx';
import { StateMessage } from './parts/StateMessage.jsx';
import { Icone } from './parts/Icone.jsx';
import { TabGuideView } from './parts/TabGuideView.jsx';
import { useAbaAtiva } from './parts/useAbaAtiva.js';
import { GUIAS } from './guias.js';
import { saudacao, dataLonga } from '../models/formato.js';

export const ABAS = [
  { id: 'visao-geral', rotulo: 'Visão geral', curto: 'Geral', icone: 'painel' },
  { id: 'estacoes', rotulo: 'Estações', curto: 'Estações', icone: 'pino' },
  { id: 'mapa', rotulo: 'Mapa de calor', curto: 'Mapa', icone: 'grade' },
  { id: 'energia', rotulo: 'Energia', curto: 'Energia', icone: 'raio' },
  { id: 'diario', rotulo: 'Diário', curto: 'Diário', icone: 'relogio' },
  { id: 'arquivo', rotulo: 'Arquivo', curto: 'Arquivo', icone: 'arquivo' },
];
const IDS = ABAS.map(a => a.id);

export function DashboardLayout({ painel, nomeEstacao, slots }) {
  const { statusGeral, erroGeral, tentarDeNovoGeral, estacoes, deviceId, selecionar, agora } = painel;
  const status = slots.status;
  const [aba, abrir] = useAbaAtiva(IDS);
  const temDados = statusGeral !== 'erro' && statusGeral !== 'sem_estacoes';
  const atual = ABAS.find(a => a.id === aba);

  // teclado nas abas: setas, Home e End (padrao WAI-ARIA)
  const teclar = ev => {
    const i = IDS.indexOf(aba);
    const destino = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: IDS.length - 1 }[ev.key];
    if (destino == null) return;
    ev.preventDefault();
    const id = IDS[(destino + IDS.length) % IDS.length];
    abrir(id);
    document.getElementById(`aba-${id}`)?.focus();
  };

  return (
    <>
      <a className="pular" href="#conteudo">Pular para o conteúdo</a>
      <header className="barra">
        <div className="embrulho barra-linha">
          <a className="marca" href="#visao-geral" aria-label="Sentinelas da Serra, visão geral">
            <BrandMark />
            <span className="marca-nome">Sentinelas<small>da Serra</small></span>
          </a>

          <nav className="nav" aria-label="Abas do painel">
            <div role="tablist" aria-label="Assuntos do painel" className="nav-abas" onKeyDown={teclar}>
              {ABAS.map(a => (
                <a
                  key={a.id}
                  id={`aba-${a.id}`}
                  href={`#${a.id}`}
                  role="tab"
                  aria-selected={aba === a.id}
                  aria-controls={`painel-${a.id}`}
                  tabIndex={aba === a.id ? 0 : -1}
                  onClick={ev => { ev.preventDefault(); abrir(a.id); }}
                >
                  <Icone nome={a.icone} tamanho={16} />
                  <span className="nav-longo">{a.rotulo}</span>
                  <span className="nav-curto" aria-hidden="true">{a.curto}</span>
                  {a.id === 'estacoes' && slots.totalEstacoes > 1 && (
                    <span className="nav-contador neutro" title={`${slots.totalEstacoes} estações`}>{slots.totalEstacoes}</span>
                  )}
                  {a.id === 'diario' && slots.eventos > 0 && (
                    <span className="nav-contador" title={`${slots.eventos} eventos recentes`}>{slots.eventos}</span>
                  )}
                </a>
              ))}
            </div>
          </nav>

          <div className="barra-direita">
            {estacoes.length > 1 && (
              <label className="seletor">
                <span className="so-leitor">Estação</span>
                <select value={deviceId || ''} onChange={e => selecionar(e.target.value)}>
                  {estacoes.map(e => <option key={e.deviceId} value={e.deviceId}>{e.nome}{e.online ? '' : ' (fora do ar)'}</option>)}
                </select>
              </label>
            )}
            {status && (
              <span className={`pilula-status ${status.online ? 'no-ar' : 'fora'}`} role="status">
                <span className="led" aria-hidden="true" />{status.texto}
              </span>
            )}
          </div>
        </div>
      </header>

      <main className="embrulho painel" id="conteudo">
        <section className="saudacao" aria-labelledby="t-saudacao">
          <h1 id="t-saudacao">{aba === 'visao-geral' ? `${saudacao(agora)}!` : atual.rotulo}</h1>
          <p>
            {nomeEstacao ? <>Vigília da <b>{nomeEstacao}</b> · </> : null}
            <span className="data">{dataLonga(agora)}</span>
          </p>
        </section>

        {statusGeral === 'erro' && (
          <section className="cartao">
            <StateMessage tipo="erro" titulo="O painel não conseguiu falar com o servidor" acao={{ rotulo: 'Tentar de novo', onClick: tentarDeNovoGeral }}>
              {erroGeral}
            </StateMessage>
          </section>
        )}
        {statusGeral === 'sem_estacoes' && (
          <section className="cartao">
            <StateMessage tipo="vazio" titulo="Nenhuma estação cadastrada">
              A primeira estação aparece aqui sozinha quando o ESP32 enviar a primeira leitura.
            </StateMessage>
          </section>
        )}

        {temDados && (
          <div className="aba-painel" role="tabpanel" id={`painel-${aba}`} aria-labelledby={`aba-${aba}`} key={aba}>
            <TabGuideView guia={GUIAS[aba]} icone={atual.icone} />

            {aba === 'visao-geral' && (
              <div className="area-visao">
                <div className="coluna-principal">
                  {slots.kpis}
                  {slots.tendencia}
                </div>
                <aside className="coluna-lateral" aria-label="Risco e estação">
                  {slots.risco}
                  {slots.estacao}
                </aside>
              </div>
            )}
            {aba === 'estacoes' && slots.estacoes}
            {aba === 'mapa' && slots.mapa}
            {aba === 'energia' && slots.energia}
            {aba === 'diario' && slots.diario}
            {aba === 'arquivo' && slots.arquivo}
          </div>
        )}
      </main>

      <footer className="rodape">
        <div className="embrulho">
          <span>Sentinelas da Serra · ESP32 + DHT22 · leitura a cada 5 min</span>
          <span>Dados reais da estação, sem simulação</span>
        </div>
      </footer>
    </>
  );
}
