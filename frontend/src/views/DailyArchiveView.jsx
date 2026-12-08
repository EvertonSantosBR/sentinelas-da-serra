// Arquivo diario: cada dia encerrado vira uma linha com o nivel que
// predominou, as 24 h divididas por nivel e os relatorios (PDF e Excel).
// As leituras de 5 min desses dias ja foram apagadas para liberar espaco.
import { StateMessage } from './parts/StateMessage.jsx';
import { Icone } from './parts/Icone.jsx';

export function DailyArchiveView({ estado, dias, restantes, expandir, erro, tentarDeNovo }) {
  return (
    <section className="cartao arquivo" aria-labelledby="t-arquivo" aria-busy={estado === 'carregando'}>
      <header className="cartao-cabeca">
        <div className="titulo-com-icone">
          <span className="kpi-icone kpi-arquivo"><Icone nome="arquivo" /></span>
          <div>
            <h2 className="cartao-titulo" id="t-arquivo">Arquivo diário</h2>
            <p className="cartao-sub">fecha de madrugada · PDF com gráficos + planilha com todas as leituras</p>
          </div>
        </div>
      </header>

      {estado === 'carregando' && <p className="mapa-carregando" role="status">Carregando dias fechados…</p>}

      {estado === 'erro' && (
        <StateMessage tipo="erro" titulo="Não foi possível carregar o arquivo diário" acao={{ rotulo: 'Tentar de novo', onClick: tentarDeNovo }}>
          {erro}
        </StateMessage>
      )}

      {estado === 'vazio' && (
        <StateMessage tipo="vazio" titulo="Nenhum dia fechado ainda">
          De madrugada o dia anterior é resumido: fica o nível que predominou e as médias de cada hora,
          o PDF e a planilha são salvos e as leituras de 5 min são apagadas para liberar espaço.
        </StateMessage>
      )}

      {estado === 'pronto' && (
        <>
          <ul className="dias">
            {dias.map(d => (
              <li key={d.chave} className="dia">
                <span className="dia-data">{d.dia}</span>
                <span className="dia-nivel">
                  {d.predominante && (
                    <span className="chip-nivel" style={{ '--cor': d.predominante.cor }}>
                      <span aria-hidden="true">{d.predominante.icone}</span>{d.predominante.rotulo}
                    </span>
                  )}
                </span>
                <span className="dia-barra" role="img" aria-label={`Horas por nível: ${d.descricaoBarra}`}>
                  {d.segmentos.map(s => <span key={s.id} title={s.dica} style={{ width: s.largura, background: s.cor }} />)}
                  {d.semLeitura && <span className="sem" title={d.semLeitura.dica} style={{ width: d.semLeitura.largura }} />}
                </span>
                <span className="dia-medidas">
                  <span>{d.temperatura}</span>
                  <span>umid. mín. {d.umidadeMin}</span>
                  {d.pior && <span>pior: {d.pior}</span>}
                </span>
                <span className="dia-arquivos">
                  {d.arquivos ? (
                    <>
                      <a href={d.arquivos.pdf} target="_blank" rel="noopener noreferrer"><Icone nome="arquivo" tamanho={15} />PDF</a>
                      <a href={d.arquivos.xlsx} rel="noopener noreferrer"><Icone nome="baixar" tamanho={15} />Excel</a>
                    </>
                  ) : (
                    <span className="aguardando">salvando…</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
          {restantes > 0 && (
            <button type="button" className="botao-texto" onClick={expandir}>Mostrar mais {restantes} dias</button>
          )}
        </>
      )}
    </section>
  );
}
