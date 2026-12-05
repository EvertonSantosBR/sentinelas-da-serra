// Converte GET /api/devices/:id/days no que a DailyArchiveView mostra:
// um dia fechado por linha, com o nivel predominante, a divisao das horas
// por nivel (barra de 24 h) e os links do PDF e do Excel.
import { NIVEIS, nivelPorId, corDoNivel } from './RiskModel.js';
import { num, rotuloDia, horaMinuto } from './formato.js';

const horas = n => `${n} h`;

export function criarModeloArquivo(resposta) {
  const dias = resposta.dias.map(d => {
    const predominante = nivelPorId(d.nivelPredominante);
    const pior = nivelPorId(d.nivelPior);
    const segmentos = NIVEIS
      .map(n => ({ id: n.id, rotulo: n.rotulo, horas: Number(d.horasPorNivel[n.id] || 0), cor: corDoNivel(n.id) }))
      .filter(s => s.horas > 0)
      .map(s => ({ ...s, largura: `${(s.horas / 24) * 100}%`, dica: `${s.rotulo}: ${horas(s.horas)}` }));
    const semLeitura = 24 - d.horasComDados;

    return {
      chave: d.dia,
      dia: rotuloDia(d.dia).completo,
      predominante: predominante && { ...predominante, cor: corDoNivel(predominante.id) },
      segmentos,
      semLeitura: semLeitura > 0 ? { largura: `${(semLeitura / 24) * 100}%`, dica: `sem leitura: ${horas(semLeitura)}` } : null,
      descricaoBarra: [...segmentos.map(s => s.dica), semLeitura > 0 && `sem leitura: ${horas(semLeitura)}`].filter(Boolean).join(', '),
      temperatura: d.temperatura.min != null ? `${num(d.temperatura.min)} a ${num(d.temperatura.max)} °C` : '—',
      umidadeMin: d.umidade.min != null ? `${num(d.umidade.min, 0)} %` : '—',
      pior: pior && d.indice.min != null && `${pior.rotulo.toLowerCase()} às ${horaMinuto(d.indice.minEm)}`,
      leituras: `${d.leituras} leituras`,
      arquivos: d.arquivos,
    };
  });
  return { estado: dias.length ? 'pronto' : 'vazio', dias };
}
