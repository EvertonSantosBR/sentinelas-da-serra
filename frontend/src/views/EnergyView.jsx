// Energia e custo da estacao: potencia media, consumo das ultimas 24 h,
// projecao do mes, consumo por dia fechado e de onde vem cada watt.
// A tarifa e editavel (fica guardada no navegador).
import { useId, useState } from 'react';
import { Icone } from './parts/Icone.jsx';

export function EnergyView({ estado, modelo, tarifa, setTarifa, tarifaPadrao }) {
  const [ativo, setAtivo] = useState(null);
  if (estado === 'carregando') {
    return (
      <section className="cartao energia" aria-busy="true" aria-label="Carregando consumo de energia">
        <div className="esq esq-linha" style={{ width: '40%' }} />
        <div className="esq esq-numero" />
        <div className="esq esq-linha" style={{ width: '100%', height: 90, marginTop: 16 }} />
      </section>
    );
  }

  const m = modelo;
  const dia = ativo != null ? m.dias[ativo] : null;
  return (
    <section className="cartao energia" aria-labelledby="t-energia">
      <header className="cartao-cabeca">
        <div className="titulo-com-icone">
          <span className="kpi-icone kpi-energia"><Icone nome="raio" /></span>
          <div>
            <h2 className="cartao-titulo" id="t-energia">Energia e custo</h2>
            <p className="cartao-sub">{m.potencia.tomada} em média na tomada · {m.potencia.placa}</p>
          </div>
        </div>
        <span className={`chip-fonte ${m.fonte}`} title={m.metodo}>{m.fonteTexto}</span>
      </header>

      <div className="energia-corpo">
      <div className="energia-esq">
      <div className="energia-numeros">
        <div>
          <span className="destaque-rotulo">Últimas 24 h</span>
          <p className="destaque-valor">{m.ultimas24h?.energia ?? '—'}</p>
          <span className="destaque-quando">{m.ultimas24h ? `${m.ultimas24h.custo} · ${m.ultimas24h.noAr}` : 'aguardando o resumo'}</span>
        </div>
        <div>
          <span className="destaque-rotulo">Projeção do mês</span>
          <p className="destaque-valor">{m.mes.custo}</p>
          <span className="destaque-quando">{m.mes.energia} · {m.mes.ano} por ano</span>
        </div>
        <Tarifa tarifa={tarifa} setTarifa={setTarifa} tarifaPadrao={tarifaPadrao} />
      </div>

      {m.dias.length > 0 && (
        <div className="energia-dias">
          <p className="mini-titulo">
            Consumo por dia fechado
            <span aria-live="polite">{dia ? ` · ${dia.rotulo}: ${dia.energia}, ${dia.custo}, ${dia.horas}` : ''}</span>
          </p>
          <ul className="mini-barras" onPointerLeave={() => setAtivo(null)}>
            {m.dias.map((d, i) => (
              <li key={d.chave} className={i === ativo ? 'ativa' : undefined}>
                <button
                  type="button"
                  onPointerEnter={() => setAtivo(i)}
                  onFocus={() => setAtivo(i)}
                  onBlur={() => setAtivo(null)}
                  aria-label={`Dia ${d.rotulo}: ${d.energia}, ${d.custo}, ${d.horas}${d.fonte === 'medido' ? ', medido' : ''}`}
                >
                  <span className="mini-barra" style={{ height: `${Math.max(4, d.altura * 100)}%` }} />
                </button>
                <span className="mini-rotulo" aria-hidden="true">{d.rotulo}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      </div>
      <div className="energia-dir">
      <div className="energia-partes">
        <p className="mini-titulo">De onde vem o consumo</p>
        <div className="barra-empilhada" role="img" aria-label={m.potencia.partes.map(p => `${p.nome} ${p.percentual}`).join(', ')}>
          {m.potencia.partes.map(p => <span key={p.id} className={`parte-${p.id}`} style={{ width: p.largura }} />)}
        </div>
        <ul className="partes-lista">
          {m.potencia.partes.map(p => (
            <li key={p.id}>
              <span className={`amostra parte-${p.id}`} aria-hidden="true" />
              <span className="parte-nome">{p.nome}<small>{p.detalhe}</small></span>
              <span className="parte-valor">{p.watts}<small>{p.percentual}</small></span>
            </li>
          ))}
        </ul>
      </div>

      <details className="metodo">
        <summary>Como o custo é calculado</summary>
        <p>{m.metodo} O custo é a energia em kWh vezes a tarifa. Com um medidor de corrente (ex.: INA219) ligado ao ESP32, o painel passa a usar o consumo medido de cada dia.</p>
      </details>
      </div>
      </div>
    </section>
  );
}

function Tarifa({ tarifa, setTarifa, tarifaPadrao }) {
  const id = useId();
  const [texto, setTexto] = useState(String(tarifa).replace('.', ','));
  const [erro, setErro] = useState(false);
  const confirmar = () => {
    const ok = setTarifa(texto);
    setErro(!ok);
    if (ok) setTexto(String(Number(texto.replace(',', '.'))).replace('.', ','));
  };
  return (
    <div className="tarifa">
      <label className="destaque-rotulo" htmlFor={id}>Tarifa de energia</label>
      <div className={`campo${erro ? ' invalido' : ''}`}>
        <span aria-hidden="true">R$</span>
        <input
          id={id} inputMode="decimal" value={texto} aria-invalid={erro} aria-describedby={`${id}-ajuda`}
          onChange={e => setTexto(e.target.value)} onBlur={confirmar}
          onKeyDown={e => { if (e.key === 'Enter') confirmar(); }}
        />
        <span aria-hidden="true">/kWh</span>
      </div>
      <span className="destaque-quando" id={`${id}-ajuda`}>
        {erro ? 'Use um valor entre 0 e 10, ex.: 0,85' : `veja na sua conta de luz (padrão ${String(tarifaPadrao).replace('.', ',')})`}
      </span>
    </div>
  );
}
