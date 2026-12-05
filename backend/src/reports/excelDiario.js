// Planilha do dia: Resumo, Por hora (com cor do nivel), todas as Leituras
// de 5 min (o dado bruto que sai do banco) e Eventos.
import ExcelJS from 'exceljs';
import { COR_NIVEL, ROTULO_NIVEL } from './relatorioDiario.js';

const argb = hex => `FF${hex.replace('#', '').toUpperCase()}`;

// Excel nao guarda fuso: grava a hora de parede de Sao Paulo (UTC-3)
const horaLocal = iso => new Date(new Date(iso).getTime() - 3 * 3600e3);

function cabecalho(ws) {
  const r = ws.getRow(1);
  r.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  r.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D221F' } };
  r.alignment = { vertical: 'middle' };
  r.height = 20;
  ws.views = [{ state: 'frozen', ySplit: 1 }];
}

export async function gerarExcel(rel, resumo, caminho) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Sentinelas da Serra';
  wb.created = new Date();

  // --- Resumo
  const r = wb.addWorksheet('Resumo');
  r.columns = [{ header: 'Item', key: 'item', width: 30 }, { header: 'Valor', key: 'valor', width: 42 }];
  const linhas = [
    ['Estação', rel.titulo],
    ['Dispositivo (MAC)', rel.deviceId],
    ['Dia', rel.diaExtenso],
    ['Nível predominante', rel.predominante.rotulo],
    ['Pior momento', `${rel.pior.rotulo} · índice ${rel.pior.indice} às ${rel.pior.quando}`],
    ['Leituras', `${rel.cobertura.leituras} de ${rel.cobertura.esperadas} (${rel.cobertura.percentual} %)`],
    ['Horas com leitura', rel.cobertura.horas],
    ...rel.estatisticas.flatMap(s => [[`${s.rotulo} · média`, s.media], [`${s.rotulo} · mínima`, s.min], ...(s.max !== '—' ? [[`${s.rotulo} · máxima`, s.max]] : [])]),
    ...rel.horasPorNivel.map(n => [`Horas em nível ${n.rotulo.toLowerCase()}`, n.horas]),
  ];
  linhas.forEach(([item, valor]) => r.addRow({ item, valor }));
  cabecalho(r);
  const linhaPred = r.getRow(5);
  if (rel.predominante.cor) linhaPred.getCell(2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argb(rel.predominante.cor) } };
  linhaPred.font = { bold: true };

  // --- Por hora
  const h = wb.addWorksheet('Por hora');
  h.columns = [
    { header: 'Hora', key: 'hora', width: 10 },
    { header: 'Leituras', key: 'n', width: 10 },
    { header: 'Temp. média (°C)', key: 'tm', width: 16, style: { numFmt: '0.0' } },
    { header: 'Temp. mín.', key: 'tmin', width: 11, style: { numFmt: '0.0' } },
    { header: 'Temp. máx.', key: 'tmax', width: 11, style: { numFmt: '0.0' } },
    { header: 'Umid. média (%)', key: 'um', width: 15, style: { numFmt: '0' } },
    { header: 'Umid. mín.', key: 'umin', width: 11, style: { numFmt: '0' } },
    { header: 'Índice médio', key: 'im', width: 13, style: { numFmt: '0.00' } },
    { header: 'Pior índice', key: 'imin', width: 12, style: { numFmt: '0.00' } },
    { header: 'Nível', key: 'nivel', width: 13 },
  ];
  for (const x of rel.porHora) {
    const row = h.addRow({
      hora: `${String(x.hora).padStart(2, '0')}:00`, n: x.leituras,
      tm: x.temperatura?.media, tmin: x.temperatura?.min, tmax: x.temperatura?.max,
      um: x.umidade?.media, umin: x.umidade?.min, im: x.indice?.media, imin: x.indice?.min,
      nivel: x.nivel ? ROTULO_NIVEL[x.nivel] : 'sem leitura',
    });
    if (x.nivel) row.getCell('nivel').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argb(COR_NIVEL[x.nivel]) } };
  }
  cabecalho(h);

  // --- Leituras de 5 min
  const l = wb.addWorksheet('Leituras');
  l.columns = [
    { header: 'Data e hora (Brasília)', key: 'quando', width: 22, style: { numFmt: 'dd/mm/yyyy hh:mm:ss' } },
    { header: 'Temperatura (°C)', key: 't', width: 16, style: { numFmt: '0.0' } },
    { header: 'Umidade (%)', key: 'u', width: 13, style: { numFmt: '0.0' } },
    { header: 'Índice', key: 'i', width: 10, style: { numFmt: '0.00' } },
    { header: 'Nível', key: 'nivel', width: 13 },
    { header: 'Sinal Wi-Fi (dBm)', key: 'rssi', width: 16 },
  ];
  for (const p of rel.serie) {
    l.addRow({ quando: horaLocal(p.registradoEm), t: p.temperatura, u: p.umidade, i: p.indice, nivel: ROTULO_NIVEL[p.nivel], rssi: p.rssi });
  }
  cabecalho(l);
  l.autoFilter = { from: 'A1', to: 'F1' };

  // --- Eventos
  const e = wb.addWorksheet('Eventos');
  e.columns = [{ header: 'Hora', key: 'quando', width: 10 }, { header: 'Evento', key: 'texto', width: 60 }];
  if (rel.eventos.length) rel.eventos.forEach(x => e.addRow(x));
  else e.addRow({ quando: '', texto: 'Nenhuma falha, reinício ou troca de rede no dia.' });
  cabecalho(e);

  await wb.xlsx.writeFile(caminho);
  return resumo;
}
