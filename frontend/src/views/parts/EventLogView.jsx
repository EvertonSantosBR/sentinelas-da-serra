// Diario da estacao: ativacoes, falhas de sensor e reinicios, em lista
// (icone, descricao, categoria, quando). Sem eventos, mostra que esta tudo bem.
import { Icone } from './Icone.jsx';

export function EventLogView({ eventos, carregando }) {
  return (
    <section className="cartao diario" aria-labelledby="t-eventos">
      <header className="cartao-cabeca">
        <div>
          <h2 className="cartao-titulo" id="t-eventos">Diário da estação</h2>
          <p className="cartao-sub">ativações, falhas do sensor e reinícios</p>
        </div>
      </header>
      {carregando && <div className="esq esq-linha" style={{ width: '80%' }} />}
      {!carregando && !eventos?.length && (
        <p className="diario-vazio"><Icone nome="relogio" tamanho={18} /> Nenhum evento recente: a estação está funcionando sem falhas.</p>
      )}
      {eventos?.length > 0 && (
        <ul className="eventos">
          {eventos.map(e => (
            <li key={e.chave}>
              <span className={`evento-icone tom-${e.tom}`}><Icone nome={e.simbolo} tamanho={18} /></span>
              <span className="evento-texto">{e.texto}<small>{e.quando} · {e.hora}</small></span>
              <span className={`chip-evento tom-${e.tom}`}>{e.categoria}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
