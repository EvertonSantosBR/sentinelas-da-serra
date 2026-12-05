// Grupo de botoes exclusivos (metrica, periodo).
export function SegmentedControl({ rotulo, opcoes, valor, onChange }) {
  return (
    <div className="segmentado" role="group" aria-label={rotulo}>
      {opcoes.map(o => (
        <button key={o.valor} type="button" aria-pressed={o.valor === valor} onClick={() => onChange(o.valor)}>
          {o.rotulo}
        </button>
      ))}
    </div>
  );
}
