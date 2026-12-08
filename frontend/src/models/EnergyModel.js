// Consumo de energia e custo da estacao.
//
// Hoje a estacao nao tem medidor de corrente: o consumo e ESTIMADO pelo
// perfil do hardware (corrente media de cada componente) x tempo no ar.
// O tempo no ar vem das proprias leituras: cada leitura prova 5 min ligada.
//
// Quando houver medidor (ex.: INA219 no 5 V do ESP32), basta a API mandar
// `energiaWh` em cada dia de GET /devices/:id/days: o dia passa a usar o
// valor medido e a interface marca a fonte como "medido", sem mudar a view.
// Funcoes puras: nada de rede, DOM ou relogio.
import { num } from './formato.js';

export const INTERVALO_LEITURA_MIN = 5;

/**
 * Perfil eletrico da estacao (ESP32 DevKit V1 + DHT22, alimentada por
 * fonte USB de 5 V). Correntes medias de datasheet/medicoes tipicas.
 * @type {{nome:string, tensaoV:number, eficienciaFonte:number,
 *         componentes:{id:string, nome:string, detalhe:string, correnteMa:number}[]}}
 */
export const PERFIL_ESTACAO = {
  nome: 'ESP32 DevKit V1 + DHT22',
  tensaoV: 5,
  eficienciaFonte: 0.75, // fonte USB em carga baixa: ~75 %
  componentes: [
    { id: 'esp32', nome: 'ESP32 com Wi-Fi', detalhe: 'média com modem-sleep e envio a cada 5 min', correnteMa: 75 },
    { id: 'placa', nome: 'Placa (USB-serial + LED)', detalhe: 'CP2102 e LED de energia', correnteMa: 12 },
    { id: 'dht22', nome: 'Sensor DHT22', detalhe: 'repouso + 1 medição a cada 5 min', correnteMa: 0.3 },
  ],
};

// Tarifa residencial media com impostos (R$/kWh). O usuario ajusta na tela.
export const TARIFA_PADRAO = 0.85;

/** Potencia media: na placa (5 V) e na tomada (somando a perda da fonte). */
export function potenciaMedia(perfil = PERFIL_ESTACAO) {
  const partes = perfil.componentes.map(c => ({ ...c, watts: (perfil.tensaoV * c.correnteMa) / 1000 }));
  const placaW = partes.reduce((s, p) => s + p.watts, 0);
  const tomadaW = placaW / perfil.eficienciaFonte;
  const perdaW = tomadaW - placaW;
  return {
    placaW,
    tomadaW,
    partes: [...partes, { id: 'fonte', nome: 'Perda da fonte USB', detalhe: `eficiência de ${Math.round(perfil.eficienciaFonte * 100)} %`, watts: perdaW }]
      .map(p => ({ ...p, fracao: p.watts / tomadaW })),
  };
}

/** Horas ligada provadas pelas leituras (cada uma cobre 5 min), limitado ao periodo. */
export const horasNoAr = (leituras, limiteH = 24) =>
  Math.min(limiteH, (Math.max(0, leituras || 0) * INTERVALO_LEITURA_MIN) / 60);

/** Wh de um periodo: medido, se houver; senao potencia x horas. */
export function energiaWh({ horas, potenciaW, medidoWh = null }) {
  if (medidoWh != null) return { wh: medidoWh, fonte: 'medido' };
  return { wh: horas * potenciaW, fonte: 'estimativa' };
}

const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export function reais(v) {
  if (v == null) return '—';
  if (v > 0 && v < 0.01) return '< R$ 0,01';
  return moeda.format(v);
}

export function energiaTexto(wh) {
  if (wh == null) return '—';
  return wh >= 1000 ? `${num(wh / 1000, 2)} kWh` : `${num(wh, wh < 10 ? 2 : 1)} Wh`;
}

/**
 * @param {{ dias?: {dia:string, leituras:number, energiaWh?:number}[],
 *           leituras24h?: number, tarifa?: number, perfil?: object }} entrada
 *   dias: dias fechados (mais recente primeiro, como a API devolve)
 */
export function criarModeloEnergia({ dias = [], leituras24h = null, tarifa = TARIFA_PADRAO, perfil = PERFIL_ESTACAO } = {}) {
  const tarifaOk = Number.isFinite(tarifa) && tarifa >= 0 ? tarifa : TARIFA_PADRAO;
  const pot = potenciaMedia(perfil);

  const porDia = dias.slice(0, 7).reverse().map(d => {
    const horas = horasNoAr(d.leituras);
    const { wh, fonte } = energiaWh({ horas, potenciaW: pot.tomadaW, medidoWh: d.energiaWh ?? null });
    return { dia: d.dia, horas, wh, fonte, custo: (wh / 1000) * tarifaOk };
  });

  const h24 = leituras24h != null ? horasNoAr(leituras24h) : null;
  const ultimas24h = h24 != null ? energiaWh({ horas: h24, potenciaW: pot.tomadaW }) : null;

  // projecao: media dos dias fechados; sem eles, estacao ligada o dia todo
  const mediaDiaWh = porDia.length ? porDia.reduce((s, d) => s + d.wh, 0) / porDia.length : pot.tomadaW * 24;
  const mesWh = mediaDiaWh * 30;
  const maiorWh = Math.max(pot.tomadaW * 24, ...porDia.map(d => d.wh));
  const fonte = porDia.some(d => d.fonte === 'medido') ? (porDia.every(d => d.fonte === 'medido') ? 'medido' : 'misto') : 'estimativa';

  return {
    fonte,
    fonteTexto: { estimativa: 'Estimativa pelo hardware', medido: 'Medido na estação', misto: 'Parte medido, parte estimado' }[fonte],
    tarifa: tarifaOk,
    potencia: {
      tomada: `${num(pot.tomadaW, 2)} W`,
      placa: `${num(pot.placaW, 2)} W na placa`,
      partes: pot.partes.map(p => ({
        id: p.id, nome: p.nome, detalhe: p.detalhe,
        watts: `${num(p.watts, p.watts < 0.01 ? 3 : 2)} W`,
        percentual: `${num(p.fracao * 100, p.fracao < 0.01 ? 1 : 0)} %`,
        largura: `${Math.max(p.fracao * 100, 0.6)}%`,
      })),
    },
    ultimas24h: ultimas24h && {
      energia: energiaTexto(ultimas24h.wh),
      custo: reais((ultimas24h.wh / 1000) * tarifaOk),
      noAr: `${num(h24, 1)} h no ar`,
      disponibilidade: h24 / 24,
    },
    mes: {
      energia: energiaTexto(mesWh),
      custo: reais((mesWh / 1000) * tarifaOk),
      ano: reais((mesWh / 1000) * tarifaOk * 12.17),
    },
    dias: porDia.map(d => ({
      chave: d.dia,
      rotulo: d.dia.slice(8, 10),
      altura: d.wh / maiorWh,
      energia: energiaTexto(d.wh),
      custo: reais(d.custo),
      horas: `${num(d.horas, 1)} h no ar`,
      fonte: d.fonte,
    })),
    metodo: `${perfil.nome}: ${num(pot.placaW, 2)} W na placa (${perfil.tensaoV} V) ÷ ${Math.round(perfil.eficienciaFonte * 100)} % da fonte = ${num(pot.tomadaW, 2)} W na tomada, vezes as horas no ar (cada leitura = ${INTERVALO_LEITURA_MIN} min).`,
  };
}
