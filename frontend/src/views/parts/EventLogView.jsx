// Diario da estacao: ativacoes, falhas de sensor e reinicios.
// Sem eventos, o bloco nao e desenhado (nada de cartao vazio).
export function EventLogView({ eventos }) {
  if (!eventos?.length) return null;
  return (
    <section className="cartao" aria-labelledby="t-eventos">
      <h2 className="rotulo" id="t-eventos">Diário da estação</h2>
      <ul className="eventos">
        {eventos.map(e => (
          <li key={e.chave}>
            <span className="ic" aria-hidden="true">{e.icone}</span>
            <span className="desc">{e.texto}</span>
            <span className="quando">{e.quando}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
