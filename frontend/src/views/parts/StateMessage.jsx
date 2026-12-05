// Mensagem de estado (erro, vazio, sem estacoes): diz o que houve e o que fazer.
export function StateMessage({ tipo, titulo, children, acao }) {
  return (
    <div className={`estado estado-${tipo}`} role={tipo === 'erro' ? 'alert' : 'status'}>
      <span className="estado-icone" aria-hidden="true">{tipo === 'erro' ? '!' : tipo === 'vazio' ? '∅' : '…'}</span>
      <div>
        <p className="estado-titulo">{titulo}</p>
        {children && <p className="estado-texto">{children}</p>}
        {acao && <button type="button" className="botao-linha" onClick={acao.onClick}>{acao.rotulo}</button>}
      </div>
    </div>
  );
}
