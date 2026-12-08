// Esqueleto da pagina. Nao busca dados: so organiza os cartoes.
//
//   barra superior  marca · navegacao em pilulas (ancoras) · estacao · status
//   saudacao        "Boa tarde" + nome da estacao e data
//   visao geral     [KPIs + grafico 24 h]  |  [risco + status da estacao]
//   mapa de calor   largura total
//   energia         [energia e custo]      |  [diario da estacao]
//   arquivo         largura total
import { BrandMark } from './parts/BrandMark.jsx';
import { StateMessage } from './parts/StateMessage.jsx';
import { Icone } from './parts/Icone.jsx';
import { useSecaoAtiva } from './parts/useSecaoAtiva.js';
import { saudacao, dataLonga } from '../models/formato.js';

const SECOES = [
  { id: 'visao-geral', rotulo: 'Visão geral', curto: 'Geral', icone: 'painel' },
  { id: 'mapa', rotulo: 'Mapa de calor', curto: 'Mapa', icone: 'grade' },
  { id: 'energia', rotulo: 'Energia', curto: 'Energia', icone: 'raio' },
  { id: 'arquivo', rotulo: 'Arquivo', curto: 'Arquivo', icone: 'arquivo' },
];

export function DashboardLayout({ painel, nomeEstacao, slots }) {
  const { statusGeral, erroGeral, tentarDeNovoGeral, estacoes, deviceId, selecionar, agora } = painel;
  const status = slots.status;
  const [ativa, setAtiva] = useSecaoAtiva(SECOES.map(s => s.id));
  const temDados = statusGeral !== 'erro' && statusGeral !== 'sem_estacoes';

  return (
    <>
      <a className="pular" href="#conteudo">Pular para o conteúdo</a>
      <header className="barra">
        <div className="embrulho barra-linha">
          <a className="marca" href="#conteudo" aria-label="Sentinelas da Serra, início">
            <BrandMark />
            <span className="marca-nome">Sentinelas<small>da Serra</small></span>
          </a>

          <nav className="nav" aria-label="Seções do painel">
            {SECOES.map(s => (
              <a
                key={s.id} href={`#${s.id}`} aria-current={ativa === s.id ? 'true' : undefined}
                onClick={() => setAtiva(s.id)}
              >
                <Icone nome={s.icone} tamanho={16} />
                <span className="nav-longo">{s.rotulo}</span>
                <span className="nav-curto" aria-hidden="true">{s.curto}</span>
              </a>
            ))}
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
          <div>
            <h1 id="t-saudacao">{saudacao(agora)}!</h1>
            <p>
              {nomeEstacao ? <>Vigília da <b>{nomeEstacao}</b> · </> : null}
              <span className="data">{dataLonga(agora)}</span>
            </p>
          </div>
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
          <>
            <div className="area-visao" id="visao-geral">
              <div className="coluna-principal">
                {slots.kpis}
                {slots.tendencia}
              </div>
              <aside className="coluna-lateral" aria-label="Risco e estação">
                {slots.risco}
                {slots.estacao}
              </aside>
            </div>

            <div className="area-mapa" id="mapa">{slots.mapa}</div>

            <div className="area-energia" id="energia">
              {slots.energia}
              <div id="diario">{slots.diario}</div>
            </div>

            <div className="area-arquivo" id="arquivo">{slots.arquivo}</div>
          </>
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
