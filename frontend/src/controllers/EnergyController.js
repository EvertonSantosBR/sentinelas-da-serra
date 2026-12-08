// Controller do painel de energia: junta os dias fechados (leituras por dia)
// e as leituras das ultimas 24 h com a tarifa escolhida pelo usuario.
// A tarifa fica guardada no navegador (localStorage), por estacao nao:
// a conta de luz e de quem olha o painel.
import { useCallback, useMemo, useState } from 'react';
import { criarModeloEnergia, TARIFA_PADRAO } from '../models/EnergyModel.js';

const CHAVE_TARIFA = 'sentinelas.tarifa';

function tarifaGuardada() {
  try {
    const v = Number(localStorage.getItem(CHAVE_TARIFA));
    return Number.isFinite(v) && v > 0 ? v : TARIFA_PADRAO;
  } catch {
    return TARIFA_PADRAO;
  }
}

export function useEnergyController({ diasFechados, leituras24h, carregando }) {
  const [tarifa, setTarifaEstado] = useState(tarifaGuardada);

  const setTarifa = useCallback(valor => {
    const v = Number(String(valor).replace(',', '.'));
    if (!Number.isFinite(v) || v < 0 || v > 10) return false;
    setTarifaEstado(v);
    try { localStorage.setItem(CHAVE_TARIFA, String(v)); } catch { /* modo privado */ }
    return true;
  }, []);

  const modelo = useMemo(
    () => criarModeloEnergia({ dias: diasFechados?.dias || [], leituras24h, tarifa }),
    [diasFechados, leituras24h, tarifa],
  );

  return {
    estado: carregando && !diasFechados ? 'carregando' : 'pronto',
    modelo,
    tarifa,
    setTarifa,
    tarifaPadrao: TARIFA_PADRAO,
  };
}
