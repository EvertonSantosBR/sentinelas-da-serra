// Fechamento diario (roda no GitHub Actions toda madrugada).
//
//   node src/jobs/fecharDia.js conferir-chave        testa a ARQUIVO_KEY sem mudar nada
//   node src/jobs/fecharDia.js consolidar            precisa de ARQUIVO_KEY
//   node src/jobs/fecharDia.js gerar --saida DIR     so leitura (chave publica)
//   node src/jobs/fecharDia.js arquivar --saida DIR  precisa de ARQUIVO_KEY
//
// consolidar: para cada dia encerrado com leituras de 5 min, grava as 24
//             horas e o resumo do dia (nada e apagado).
// gerar:      para cada dia consolidado e ainda nao arquivado, cria
//             relatorios/<MAC>/<ano>/<dia>.pdf e .xlsx + manifesto.json.
// arquivar:   depois que o workflow salvou os arquivos no GitHub, confere
//             a contagem e apaga as leituras de 5 min daquele dia.
import fs from 'node:fs';
import path from 'node:path';
import { lerConfig, criarClienteSupabase } from '../config/database.js';
import { DailyArchiveModel } from '../models/DailyArchiveModel.js';
import { montarRelatorio } from '../reports/relatorioDiario.js';
import { gerarPdf } from '../reports/pdfDiario.js';
import { gerarExcel } from '../reports/excelDiario.js';

const REPO = process.env.GITHUB_REPOSITORY || 'EvertonSantosBR/sentinelas-da-serra';
const RAMO = process.env.RAMO_ARQUIVO || 'arquivo';

export function caminhosDoArquivo(deviceId, dia) {
  const pasta = `relatorios/${deviceId.replaceAll(':', '')}/${dia.slice(0, 4)}`;
  const base = `${pasta}/${dia}`;
  return {
    pasta,
    pdf: `${base}.pdf`,
    xlsx: `${base}.xlsx`,
    // PDF abre no visualizador do GitHub; Excel baixa direto
    urlPdf: `https://github.com/${REPO}/blob/${RAMO}/${base}.pdf`,
    urlXlsx: `https://github.com/${REPO}/raw/${RAMO}/${base}.xlsx`,
  };
}

function argumento(nome, padrao) {
  const i = process.argv.indexOf(nome);
  return i > -1 ? process.argv[i + 1] : padrao;
}

// No GitHub Actions, "::error::" vira anotacao visivel no resumo do workflow
// (inclusive para quem nao esta logado), sem precisar abrir o log.
const anotar = (nivel, msg) => console.log(`::${nivel}::${String(msg).replace(/\r?\n/g, ' ')}`);

/** Chama consolidar_dia para hoje: chave certa -> "ainda nao terminou"; errada -> "chave invalida". */
async function conferirChave(model) {
  if (!model.chave) throw new Error('ARQUIVO_KEY vazia.');
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  try {
    await model.consolidar('00:00:00:00:00:00', hoje);
  } catch (e) {
    if (/ainda nao terminou/.test(e.message)) return console.log('ARQUIVO_KEY confere com o banco.');
    if (/chave invalida/.test(e.message)) {
      throw new Error('ARQUIVO_KEY nao confere com privado.config no Supabase. Copie de novo o valor (select valor from privado.config where chave = \'arquivo_key\') e atualize o segredo no GitHub.');
    }
    throw e;
  }
  throw new Error('consolidar_dia aceitou o dia de hoje: confira a migracao 003.');
}

async function consolidar(model) {
  const dias = await model.diasAbertos();
  if (!dias.length) return console.log('Nenhum dia encerrado com leituras de 5 min.');
  // um dia com problema nao impede os outros; a falha e relatada no fim
  let falhas = 0;
  for (const d of dias) {
    try {
      const r = await model.consolidar(d.deviceId, d.dia);
      console.log(`consolidado ${d.deviceId} ${d.dia}: ${r.leituras} leituras, ${r.horas_com_dados} h, predominante ${r.nivel_predominante}`);
    } catch (e) {
      falhas++;
      anotar('error', `nao consolidou ${d.deviceId} ${d.dia}: ${e.message}`);
    }
  }
  if (falhas === dias.length) throw new Error(`nenhum dos ${dias.length} dia(s) foi consolidado`);
  if (falhas) process.exitCode = 1;
}

async function gerar(model, saida) {
  const pendentes = await model.pendentesDeArquivo();
  fs.mkdirSync(saida, { recursive: true });
  const manifesto = [];
  for (const resumo of pendentes) {
    const [horas, leituras, dispositivo] = await Promise.all([
      model.horasDoDia(resumo.deviceId, resumo.dia),
      model.leiturasDoDia(resumo.deviceId, resumo.dia),
      model.nomeDoDispositivo(resumo.deviceId),
    ]);
    if (leituras.length !== resumo.leituras) {
      // chegou leitura atrasada depois de consolidar: o proximo ciclo reconsolida
      anotar('warning', `pulando ${resumo.deviceId} ${resumo.dia}: banco tem ${leituras.length}, resumo diz ${resumo.leituras} (reconsolida na proxima noite)`);
      continue;
    }
    const c = caminhosDoArquivo(resumo.deviceId, resumo.dia);
    fs.mkdirSync(path.join(saida, c.pasta), { recursive: true });
    const rel = montarRelatorio({ resumo, horas, leituras, dispositivo });
    await gerarPdf(rel, path.join(saida, c.pdf));
    await gerarExcel(rel, resumo, path.join(saida, c.xlsx));
    manifesto.push({ deviceId: resumo.deviceId, dia: resumo.dia, total: leituras.length, pdf: c.urlPdf, xlsx: c.urlXlsx });
    console.log(`gerado ${c.pdf} e ${c.xlsx} (${leituras.length} leituras)`);
  }
  fs.writeFileSync(path.join(saida, 'manifesto.json'), JSON.stringify(manifesto, null, 2));
  console.log(`${manifesto.length} dia(s) prontos para arquivar.`);
}

async function arquivar(model, saida) {
  const manifesto = JSON.parse(fs.readFileSync(path.join(saida, 'manifesto.json'), 'utf8'));
  for (const m of manifesto) {
    const r = await model.arquivar(m);
    console.log(`arquivado ${m.deviceId} ${m.dia}: ${r.apagadas} leituras de 5 min apagadas`);
  }
}

async function principal() {
  const etapa = process.argv[2];
  const saida = argumento('--saida', 'arquivo-gerado');
  const config = lerConfig();
  const model = new DailyArchiveModel(criarClienteSupabase(config), process.env.ARQUIVO_KEY || null);
  if (etapa === 'conferir-chave') await conferirChave(model);
  else if (etapa === 'consolidar') await consolidar(model);
  else if (etapa === 'gerar') await gerar(model, saida);
  else if (etapa === 'arquivar') await arquivar(model, saida);
  else throw new Error('uso: fecharDia.js conferir-chave | consolidar | gerar --saida DIR | arquivar --saida DIR');
}

if (process.argv[1] && path.basename(process.argv[1]) === 'fecharDia.js') {
  principal().catch(e => { anotar('error', e.message); process.exitCode = 1; });
}
