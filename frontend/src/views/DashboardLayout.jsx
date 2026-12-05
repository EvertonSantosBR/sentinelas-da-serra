// Esqueleto da pagina: barra com marca, estacao e status; area principal
// com resumo, mapa de calor, diario e arquivo diario; rodape. Nao busca dados: so organiza.
import { BrandMark } from './parts/BrandMark.jsx';
import { TopographyBackdrop } from './parts/TopographyBackdrop.jsx';
import { StateMessage } from './parts/StateMessage.jsx';

export function DashboardLayout({ painel, resumo, mapa, diario, arquivo }) {
  const { statusGeral, erroGeral, tentarDeNovoGeral, estacoes, deviceId, selecionar } = painel;
  const status = resumo.modelo?.status;

  return (
    <>
      <TopographyBackdrop />
      <header className="barra">
        <div className="embrulho">
          <span className="marca">
            <BrandMark />
            <span className="marca-nome">Sentinelas<br />da Serra<small>PAINEL DE VIGÍLIA</small></span>
          </span>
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
              <span className={`pilula ${status.online ? 'no-ar' : 'fora'}`} role="status">
                <span className="led" aria-hidden="true" />{status.texto}
              </span>
            )}
          </div>
        </div>
      </header>

      <main className="embrulho painel">
        {statusGeral === 'erro' && (
          <section className="cartao largo">
            <StateMessage tipo="erro" titulo="O painel não conseguiu falar com o servidor" acao={{ rotulo: 'Tentar de novo', onClick: tentarDeNovoGeral }}>
              {erroGeral}
            </StateMessage>
          </section>
        )}
        {statusGeral === 'sem_estacoes' && (
          <section className="cartao largo">
            <StateMessage tipo="vazio" titulo="Nenhuma estação cadastrada">
              A primeira estação aparece aqui sozinha quando o ESP32 enviar a primeira leitura.
            </StateMessage>
          </section>
        )}
        {statusGeral !== 'erro' && statusGeral !== 'sem_estacoes' && (
          <>
            {resumo.view}
            {mapa}
            {diario}
            {arquivo}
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
