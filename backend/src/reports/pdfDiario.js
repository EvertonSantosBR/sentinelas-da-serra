// PDF do dia: pagina 1 = resumo (nivel predominante, horas por nivel,
// estatisticas, faixa horaria, eventos); pagina 2 = graficos de
// temperatura, umidade e indice de risco ao longo das 24 h.
import fs from 'node:fs';
import PDFDocument from 'pdfkit';
import { NIVEIS } from '../models/RiskScale.js';
import { COR_NIVEL, COR_TEMP, COR_UMID, COR_INDICE, fmtNum } from './relatorioDiario.js';

const TINTA = '#1d221f', CINZA = '#5f675f', LINHA = '#ddd4c3', BRASA = '#c94e12', PAPEL = '#fbf8f1';
const M = 42; // margem
const LARG = 595.28 - 2 * M;

function escalaBonita(min, max, n = 4) {
  if (max - min < 1) { min -= 0.5; max += 0.5; }
  const bruto = (max - min) / n;
  const mag = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 2.5, 5, 10].map(f => f * mag).find(p => p >= bruto);
  const ini = Math.floor(min / passo) * passo, fim = Math.ceil(max / passo) * passo;
  const marcas = [];
  for (let v = ini; v <= fim + passo / 2; v += passo) marcas.push(+v.toFixed(6));
  return { ini, fim, marcas, passo };
}

function cabecalho(doc, rel) {
  // faixa listrada da placa de vigia
  for (let x = 0; x < 595.28; x += 14) {
    doc.save().moveTo(x, 0).lineTo(x + 7, 0).lineTo(x + 1, 8).lineTo(x - 6, 8).fill(BRASA).restore();
  }
  doc.fillColor(BRASA).font('Helvetica-Bold').fontSize(9).text('SENTINELAS DA SERRA  ·  RELATÓRIO DIÁRIO', M, 26, { characterSpacing: 1.5 });
  doc.fillColor(TINTA).font('Helvetica-Bold').fontSize(24).text(rel.titulo, M, 42);
  const sub = [rel.diaExtenso, rel.local, rel.titulo !== rel.deviceId && rel.deviceId].filter(Boolean).join('  ·  ');
  doc.fillColor(CINZA).font('Helvetica').fontSize(10).text(sub, M, 72);
  doc.moveTo(M, 92).lineTo(M + LARG, 92).lineWidth(0.8).strokeColor(LINHA).stroke();
}

function rodape(doc, pagina) {
  // escreve abaixo da margem sem que o pdfkit abra uma pagina nova
  const margem = doc.page.margins.bottom;
  doc.page.margins.bottom = 0;
  doc.fillColor(CINZA).font('Helvetica').fontSize(7.5)
    .text('Índice de Angström I = U/20 + (27 - T)/10. Quanto menor, maior o risco. Indicador da condição do ar; não substitui alertas da Defesa Civil e do INPE.', M, 806, { width: LARG - 50, lineBreak: false })
    .text(`Página ${pagina}/2`, M + LARG - 50, 806, { width: 50, align: 'right', lineBreak: false });
  doc.page.margins.bottom = margem;
}

function blocoPredominante(doc, rel, y) {
  doc.roundedRect(M, y, LARG, 96, 8).fillAndStroke(PAPEL, LINHA);
  doc.roundedRect(M + 14, y + 16, 10, 64, 3).fill(rel.predominante.cor || CINZA);
  doc.fillColor(CINZA).font('Helvetica-Bold').fontSize(8).text('NÍVEL PREDOMINANTE NO DIA', M + 36, y + 16, { characterSpacing: 1 });
  doc.fillColor(TINTA).font('Helvetica-Bold').fontSize(30).text((rel.predominante.rotulo || '—').toUpperCase(), M + 36, y + 30);
  const h = rel.horasPorNivel.find(n => n.id === rel.predominante.id)?.horas ?? 0;
  doc.fillColor(CINZA).font('Helvetica').fontSize(9.5).text(`${h} das ${rel.cobertura.horas} horas com leitura`, M + 36, y + 66);

  const xd = M + LARG / 2 + 10;
  doc.fillColor(CINZA).font('Helvetica-Bold').fontSize(8).text('PIOR MOMENTO', xd, y + 16, { characterSpacing: 1 });
  doc.fillColor(TINTA).font('Helvetica-Bold').fontSize(13).text(`${rel.pior.rotulo || '—'} · índice ${rel.pior.indice} às ${rel.pior.quando}`, xd, y + 30, { width: LARG / 2 - 24 });
  doc.fillColor(CINZA).font('Helvetica-Bold').fontSize(8).text('COBERTURA', xd, y + 56, { characterSpacing: 1 });
  doc.fillColor(TINTA).font('Helvetica').fontSize(10.5).text(`${rel.cobertura.leituras} de ${rel.cobertura.esperadas} leituras (${rel.cobertura.percentual} %)`, xd, y + 69);
  return y + 96;
}

function barraNiveis(doc, rel, y) {
  doc.fillColor(CINZA).font('Helvetica-Bold').fontSize(8).text('HORAS EM CADA NÍVEL DE RISCO', M, y, { characterSpacing: 1 });
  y += 14;
  const total = rel.horasPorNivel.reduce((s, n) => s + n.horas, 0) || 1;
  let x = M;
  for (const n of rel.horasPorNivel) {
    if (!n.horas) continue;
    const w = (n.horas / total) * LARG;
    doc.rect(x, y, Math.max(0, w - 2), 16).fill(n.cor);
    x += w;
  }
  y += 24;
  let lx = M;
  for (const n of rel.horasPorNivel) {
    doc.rect(lx, y + 1, 8, 8).fill(n.cor);
    const t = `${n.rotulo} ${n.horas} h`;
    doc.fillColor(n.horas ? TINTA : CINZA).font(n.horas ? 'Helvetica-Bold' : 'Helvetica').fontSize(9).text(t, lx + 12, y, { lineBreak: false });
    lx += 14 + doc.widthOfString(t) + 16;
  }
  return y + 18;
}

function tabela(doc, rel, y) {
  const cols = [{ t: '', w: 130 }, { t: 'MÉDIA', w: 90 }, { t: 'MÍNIMA', w: 150 }, { t: 'MÁXIMA', w: LARG - 370 }];
  let x = M;
  doc.font('Helvetica-Bold').fontSize(8).fillColor(CINZA);
  for (const c of cols) { doc.text(c.t, x, y, { width: c.w, characterSpacing: 1 }); x += c.w; }
  y += 14;
  for (const r of rel.estatisticas) {
    doc.moveTo(M, y - 3).lineTo(M + LARG, y - 3).lineWidth(0.6).strokeColor(LINHA).stroke();
    x = M;
    const valores = [r.rotulo, r.media, r.min, r.max];
    valores.forEach((v, i) => {
      doc.font(i === 0 ? 'Helvetica-Bold' : 'Helvetica').fontSize(10).fillColor(TINTA).text(v, x, y + 3, { width: cols[i].w - 6 });
      x += cols[i].w;
    });
    y += 22;
  }
  return y;
}

function faixaHoraria(doc, rel, y) {
  doc.fillColor(CINZA).font('Helvetica-Bold').fontSize(8).text('RISCO HORA A HORA (MÉDIA DO ÍNDICE NA HORA)', M, y, { characterSpacing: 1 });
  if (rel.porHora.some(h => !h.nivel)) doc.fillColor(CINZA).font('Helvetica').fontSize(7.5).text('quadro vazio = hora sem leitura', M + LARG - 140, y, { width: 140, align: 'right', lineBreak: false });
  y += 14;
  const w = LARG / 24;
  for (const h of rel.porHora) {
    const x = M + h.hora * w;
    if (h.nivel) doc.rect(x + 1, y, w - 2, 22).fill(COR_NIVEL[h.nivel]);
    else doc.rect(x + 1, y, w - 2, 22).lineWidth(0.6).strokeColor(LINHA).stroke();
    if (h.hora % 3 === 0) doc.fillColor(CINZA).font('Helvetica').fontSize(7.5).text(`${String(h.hora).padStart(2, '0')}h`, x + 1, y + 26, { lineBreak: false });
  }
  return y + 40;
}

function eventos(doc, rel, y) {
  doc.fillColor(CINZA).font('Helvetica-Bold').fontSize(8).text('DIÁRIO DA ESTAÇÃO', M, y, { characterSpacing: 1 });
  y += 14;
  if (!rel.eventos.length) {
    doc.fillColor(TINTA).font('Helvetica').fontSize(10).text('Nenhuma falha, reinício ou troca de rede no dia.', M, y);
    return y + 16;
  }
  for (const e of rel.eventos.slice(0, 14)) {
    doc.fillColor(CINZA).font('Helvetica-Bold').fontSize(9.5).text(e.quando, M, y, { width: 44 });
    doc.fillColor(TINTA).font('Helvetica').fontSize(9.5).text(e.texto, M + 48, y, { width: LARG - 48 });
    y += 15;
  }
  return y;
}

/** Grafico de linha 0-24 h. faixas: [{de, ate, cor}] desenhadas ao fundo. */
function grafico(doc, { y, altura = 170, titulo, serie, campo, cor, casas = 1, faixas, nota }) {
  const e = 34, topo = y + 18, ih = altura - 40, iw = LARG - e - 6;
  doc.fillColor(TINTA).font('Helvetica-Bold').fontSize(11).text(titulo, M, y);
  if (nota) doc.fillColor(CINZA).font('Helvetica').fontSize(8.5).text(nota, M + doc.widthOfString(titulo) + 70, y + 2, { lineBreak: false });
  const pts = serie.filter(p => p[campo] != null);
  if (!pts.length) {
    doc.fillColor(CINZA).font('Helvetica').fontSize(10).text('Sem leituras.', M, topo + 20);
    return y + altura;
  }
  const vs = pts.map(p => p[campo]);
  const esc = escalaBonita(Math.min(...vs), Math.max(...vs));
  const X = m => M + e + (m / 1440) * iw;
  const Y = v => topo + ih - ((v - esc.ini) / (esc.fim - esc.ini)) * ih;

  if (faixas) {
    for (const f of faixas) {
      const a = Math.max(f.de, esc.ini), b = Math.min(f.ate, esc.fim);
      if (b <= a) continue;
      doc.save().fillOpacity(0.13).rect(M + e, Y(b), iw, Y(a) - Y(b)).fill(f.cor).restore();
    }
  }
  for (const v of esc.marcas) {
    doc.moveTo(M + e, Y(v)).lineTo(M + e + iw, Y(v)).lineWidth(0.5).strokeColor(LINHA).stroke();
    doc.fillColor(CINZA).font('Helvetica').fontSize(7.5).text(fmtNum(v, esc.passo < 1 ? 1 : 0), M, Y(v) - 3.5, { width: e - 6, align: 'right', lineBreak: false });
  }
  for (let h = 0; h <= 24; h += 3) {
    doc.fillColor(CINZA).font('Helvetica').fontSize(7.5).text(`${String(h % 24).padStart(2, '0')}h`, X(h * 60) - 8, topo + ih + 5, { width: 16, align: 'center', lineBreak: false });
  }
  // linha, quebrada onde faltam mais de 20 min de leituras
  doc.save().lineWidth(1.6).strokeColor(cor).lineJoin('round').lineCap('round');
  let aberto = false;
  pts.forEach((p, i) => {
    const novo = !i || p.minuto - pts[i - 1].minuto > 20;
    if (novo) { if (aberto) doc.stroke(); doc.moveTo(X(p.minuto), Y(p[campo])); aberto = true; }
    else doc.lineTo(X(p.minuto), Y(p[campo]));
  });
  if (aberto) doc.stroke();
  doc.restore();

  // marca min e max
  const pMin = pts.reduce((a, b) => (b[campo] < a[campo] ? b : a));
  const pMax = pts.reduce((a, b) => (b[campo] > a[campo] ? b : a));
  for (const [p, rot, acima] of [[pMax, 'máx', true], [pMin, 'mín', false]]) {
    const py = Y(p[campo]);
    // rotulo fica dentro da area do grafico: acima/abaixo do ponto conforme o espaco
    const ly = acima ? (py - 12 < topo ? py + 4 : py - 12) : (py + 14 > topo + ih ? py - 12 : py + 4);
    doc.circle(X(p.minuto), py, 2.6).fill(cor);
    const rotulo = `${rot} ${fmtNum(p[campo], casas)}`;
    const lx = Math.min(X(p.minuto) + 4, M + LARG - 60);
    doc.font('Helvetica-Bold').fontSize(8);
    // fundo branco: a linha com ruido passaria por cima do texto
    doc.save().fillOpacity(0.9).rect(lx - 2, ly - 1.5, doc.widthOfString(rotulo) + 4, 11).fill('#ffffff').restore();
    doc.fillColor(TINTA).text(rotulo, lx, ly, { lineBreak: false });
  }
  return y + altura;
}

export function gerarPdf(rel, caminho) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4', margin: M,
      info: { Title: `Relatório diário ${rel.titulo} ${rel.dia}`, Author: 'Sentinelas da Serra' },
    });
    const saida = fs.createWriteStream(caminho);
    saida.on('finish', resolve);
    saida.on('error', reject);
    doc.pipe(saida);

    cabecalho(doc, rel);
    let y = blocoPredominante(doc, rel, 108);
    y = barraNiveis(doc, rel, y + 22);
    y = tabela(doc, rel, y + 20);
    y = faixaHoraria(doc, rel, y + 18);
    eventos(doc, rel, y + 14);
    rodape(doc, 1);

    doc.addPage();
    cabecalho(doc, rel);
    const faixasRisco = NIVEIS.map((n, i) => ({ de: Number.isFinite(n.min) ? n.min : -10, ate: i ? NIVEIS[i - 1].min : 20, cor: COR_NIVEL[n.id] }));
    y = grafico(doc, { y: 110, titulo: 'Índice de risco (Angström)', serie: rel.serie, campo: 'indice', cor: COR_INDICE, casas: 2, faixas: faixasRisco, nota: 'faixas coloridas = níveis de risco; mais baixo = mais perigoso' });
    y = grafico(doc, { y: y + 20, titulo: 'Temperatura (°C)', serie: rel.serie, campo: 'temperatura', cor: COR_TEMP });
    grafico(doc, { y: y + 20, titulo: 'Umidade relativa (%)', serie: rel.serie, campo: 'umidade', cor: COR_UMID, casas: 0 });
    rodape(doc, 2);
    doc.end();
  });
}
