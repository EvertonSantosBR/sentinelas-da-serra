// GET /api/devices                  -> lista com a ultima leitura de cada aparelho
// GET /api/devices/:deviceId/summary -> numeros do painel de resumo
import { HttpError } from '../middleware/errors.js';
import { pontoOrvalho, sensacaoTermica, tendenciaPorHora } from '../models/ClimateMetrics.js';
import { indiceAngstrom, nivelDoIndice } from '../models/RiskScale.js';
import { LEITURAS_POR_HORA } from '../config/database.js';
import { lerDeviceId } from './validacao.js';

// sem leitura ha mais de 12 min (2 ciclos + folga) = fora do ar
export const MINUTOS_ONLINE = 12;

export function criarDeviceController(model, relogio = () => new Date()) {
  return {
    async listar(_req, res) {
      const lista = await model.listarDispositivos();
      const agora = relogio();
      res.set('Cache-Control', 'public, max-age=30');
      res.json({ dispositivos: lista.map(d => ({ ...d, online: estaOnline(d.vistoEm, agora) })) });
    },

    async resumo(req, res) {
      const deviceId = lerDeviceId(req.params.deviceId);
      const dispositivo = await model.buscarDispositivo(deviceId);
      if (!dispositivo) throw new HttpError(404, 'dispositivo_inexistente', 'Dispositivo não encontrado.');

      const [serie, eventos] = await Promise.all([
        model.leiturasRecentes(deviceId, 24),
        model.eventosRecentes(deviceId, 6),
      ]);
      const agora = relogio();
      const ult = dispositivo.ultimaLeitura;

      res.set('Cache-Control', 'public, max-age=30');
      res.json({
        dispositivo: {
          deviceId,
          nome: dispositivo.nome,
          localidade: dispositivo.localidade,
          vistoEm: dispositivo.vistoEm,
          online: estaOnline(dispositivo.vistoEm, agora),
        },
        atual: ult && {
          ...ult,
          pontoOrvalho: pontoOrvalho(ult.temperatura, ult.umidade),
          sensacaoTermica: sensacaoTermica(ult.temperatura, ult.umidade),
          tendencia: {
            temperatura: tendenciaPorHora(serie, 'temperatura'),
            umidade: tendenciaPorHora(serie, 'umidade'),
          },
          rssi: serie.at(-1)?.rssi ?? null,
        },
        ultimas24h: resumir24h(serie),
        eventos,
      });
    },
  };
}

export function estaOnline(vistoEm, agora) {
  return !!vistoEm && agora - Date.parse(vistoEm) <= MINUTOS_ONLINE * 60e3;
}

function resumir24h(serie) {
  if (!serie.length) return { leituras: 0, cobertura: 0, temperatura: null, umidade: null, risco: null };
  const porValor = (campo, cmp) => serie.reduce((a, b) => (cmp(b[campo], a[campo]) ? b : a));
  const tMax = porValor('temperatura', (x, y) => x > y);
  const tMin = porValor('temperatura', (x, y) => x < y);
  const uMin = porValor('umidade', (x, y) => x < y);
  const uMax = porValor('umidade', (x, y) => x > y);
  const comIndice = serie.map(p => ({ ...p, indice: indiceAngstrom(p.temperatura, p.umidade) }));
  const pior = comIndice.reduce((a, b) => (b.indice < a.indice ? b : a));
  return {
    leituras: serie.length,
    cobertura: Math.min(1, Math.round((serie.length / (24 * LEITURAS_POR_HORA)) * 100) / 100),
    desde: serie[0].registradoEm,
    temperatura: {
      min: tMin.temperatura, minEm: tMin.registradoEm,
      max: tMax.temperatura, maxEm: tMax.registradoEm,
    },
    umidade: {
      min: uMin.umidade, minEm: uMin.registradoEm,
      max: uMax.umidade, maxEm: uMax.registradoEm,
    },
    risco: { piorIndice: pior.indice, piorNivel: nivelDoIndice(pior.indice), piorEm: pior.registradoEm },
  };
}
