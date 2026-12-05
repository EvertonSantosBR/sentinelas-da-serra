// GET /api/devices                  -> lista com a ultima leitura de cada aparelho
// GET /api/devices/:deviceId/summary -> numeros do painel de resumo
// GET /api/devices/:deviceId/days    -> dias fechados (nivel predominante + PDF/Excel)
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

      const agora = relogio();
      const [serie, horas, eventos] = await Promise.all([
        model.leiturasRecentes(deviceId, 24),
        model.horasArquivadas(deviceId, new Date(agora.getTime() - 24 * 3600e3)),
        model.eventosRecentes(deviceId, 6),
      ]);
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
        ultimas24h: resumir24h(serie, horas),
        eventos,
      });
    },

    async diasFechados(req, res) {
      const deviceId = lerDeviceId(req.params.deviceId);
      const limite = req.query.limite == null ? 30 : Number(req.query.limite);
      if (!Number.isInteger(limite) || limite < 1 || limite > 366) {
        throw new HttpError(400, 'limite_invalido', 'limite deve ser um inteiro entre 1 e 366.');
      }
      if (!(await model.buscarDispositivo(deviceId))) throw new HttpError(404, 'dispositivo_inexistente', 'Dispositivo não encontrado.');
      // os dias so mudam no fechamento da madrugada
      res.set('Cache-Control', 'public, max-age=300');
      res.json({ deviceId, dias: await model.diasFechados(deviceId, limite) });
    },
  };
}

export function estaOnline(vistoEm, agora) {
  return !!vistoEm && agora - Date.parse(vistoEm) <= MINUTOS_ONLINE * 60e3;
}

/**
 * Extremos das ultimas 24 h juntando as leituras de 5 min que ainda existem
 * com as horas ja fechadas (cujas leituras foram apagadas no fechamento).
 * Para uma hora fechada so se sabe a hora do extremo, nao o minuto:
 * esses extremos saem com porHora = true.
 */
export function resumir24h(serie, horas = []) {
  // hora fechada que ainda tem leituras de 5 min (fechamento em andamento) nao conta duas vezes
  const cobertas = new Set(serie.map(p => inicioDaHora(p.registradoEm)));
  const fechadas = horas.filter(h => !cobertas.has(h.inicio));
  const leituras = serie.length + fechadas.reduce((s, h) => s + h.leituras, 0);
  if (!leituras) return { leituras: 0, cobertura: 0, temperatura: null, umidade: null, risco: null };

  const candidatos = (campo, ext) => [
    ...serie.map(p => ({ valor: campo === 'indice' ? indiceAngstrom(p.temperatura, p.umidade) : p[campo], em: p.registradoEm, porHora: false })),
    ...fechadas.map(h => ({ valor: h[campo][ext], em: h.inicio, porHora: true })),
  ].filter(c => c.valor != null);
  const extremo = (campo, ext) => {
    const lista = candidatos(campo, ext);
    if (!lista.length) return null;
    // empate: fica o mais recente
    return lista.reduce((a, b) => ((ext === 'min' ? b.valor <= a.valor : b.valor >= a.valor) ? b : a));
  };
  const par = campo => {
    const mn = extremo(campo, 'min');
    const mx = extremo(campo, 'max');
    return mn && {
      min: mn.valor, minEm: mn.em, minPorHora: mn.porHora,
      max: mx.valor, maxEm: mx.em, maxPorHora: mx.porHora,
    };
  };
  const pior = extremo('indice', 'min');
  const desde = [serie[0]?.registradoEm, fechadas[0]?.inicio].filter(Boolean).sort()[0];

  return {
    leituras,
    leiturasArquivadas: leituras - serie.length,
    cobertura: Math.min(1, Math.round((leituras / (24 * LEITURAS_POR_HORA)) * 100) / 100),
    desde,
    temperatura: par('temperatura'),
    umidade: par('umidade'),
    risco: pior && { piorIndice: pior.valor, piorNivel: nivelDoIndice(pior.valor), piorEm: pior.em, piorPorHora: pior.porHora },
  };
}

function inicioDaHora(iso) {
  const d = new Date(iso);
  d.setUTCMinutes(0, 0, 0); // UTC-3 tem offset inteiro: inicio da hora UTC = inicio da hora local
  return d.toISOString();
}