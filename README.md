# Sentinelas da Serra

Estações ESP32 + DHT22 que medem temperatura e umidade a cada 5 minutos. Um painel
responsivo mostra o **risco de incêndio** (Índice de Angström) e um **mapa de calor
horário** montado só com leituras reais.

- Painel: https://evertonsantosbr.github.io/sentinelas-da-serra/
- API: https://sentinelas-da-serra-api.onrender.com/api/health

## Fluxo dos dados

```
ESP32 + DHT22
   │  POST /api/telemetry  {device_id, chave, temperatura, umidade, rssi, ssid}
   │  (se a API não responder, o firmware grava direto na função do banco)
   ▼
backend/ (Express no Render)
   routes/telemetryRoutes ─▶ controllers/TelemetryController (valida)
                           ─▶ models/DeviceTelemetryModel.registrarLeitura
   ▼
Supabase (Postgres)
   registrar_leitura()  confere a chave do dispositivo e grava em `leituras`
   mapa_calor()         agrega por dia × hora no fuso America/Sao_Paulo (máx. 744 linhas)
   ▲
backend/  GET /api/heatmap?device=MAC&dias=14
   HeatmapController ─▶ DeviceTelemetryModel.agregacaoHoraria (RPC mapa_calor)
                     ─▶ models/HeatmapGrid.montarMapaDeCalor (grade, cobertura, suficiência)
   ▼
frontend/ (React no GitHub Pages)
   services/telemetryService ─▶ controllers/HeatmapViewController (estado, métrica, período)
                             ─▶ models/HeatmapModel (cores, legenda, dicas, estado da view)
                             ─▶ views/DeviceHeatmapView (grade, dica, legenda, tabela)
```

### Fechamento diário (libera espaço sem perder o histórico)

Durante o dia a estação grava uma leitura a cada 5 min (288 por dia). De madrugada (tentativas entre 00h17 e 05h43, porque o GitHub atrasa agendamentos) o workflow
`.github/workflows/fechamento.yml` fecha o dia anterior:

```
1. consolidar  consolidar_dia()  grava 24 linhas em `leituras_horarias` (média/mín/máx por hora)
                                 e 1 linha em `resumo_diario` (nível predominante, pior momento,
                                 horas em cada nível, extremos, eventos). Nada é apagado.
2. gerar       fecharDia.js      PDF (resumo + gráficos de índice, temperatura e umidade) e
                                 Excel (resumo, por hora, todas as leituras de 5 min, eventos)
3. salvar      git push          relatorios/<MAC>/<ano>/<dia>.pdf|.xlsx no ramo `arquivo`
4. arquivar    arquivar_dia()    confere que a contagem bate com o resumo e só então apaga as
                                 leituras de 5 min do dia (a última leitura do aparelho fica)
```

- **Predominante** = o nível com mais horas no dia (cada hora vale pela média do índice);
  empate fica com o mais grave. O **pior momento** (menor índice) é guardado à parte.
- O mapa de calor lê `leituras_horarias` para dias fechados e as leituras brutas para hoje,
  então continua igual depois da limpeza. O resumo de 24 h também junta as duas fontes.
- 288 linhas/dia viram 25 (24 horas + 1 resumo): cerca de 92 % a menos no banco.
- Se o push dos arquivos falhar, o job para antes de apagar. Se chegar leitura atrasada
  depois de consolidar, o dia é pulado e reconsolidado na próxima noite.
- O painel mostra o **Arquivo diário** (GET `/api/devices/:id/days`) com o nível predominante,
  a barra de horas por nível e os links do PDF e do Excel.

## Estrutura

```
backend/
  src/config/database.js           ambiente + cliente Supabase (único lugar que lê variáveis)
  src/models/DeviceTelemetryModel.js  todas as consultas ao banco
  src/models/HeatmapGrid.js        monta a grade dia × hora (função pura, testada)
  src/models/RiskScale.js          níveis de risco (mesmos limites do SQL)
  src/models/ClimateMetrics.js     sensação térmica, tendência
  src/controllers/                 Heatmap, Telemetry, Device + validação de entrada
  src/models/DailyArchiveModel.js  fechamento diário (consolidar, horas, leituras, arquivar)
  src/reports/                     relatorioDiario (dados), pdfDiario (pdfkit), excelDiario (exceljs)
  src/jobs/fecharDia.js            CLI do fechamento: consolidar | gerar | arquivar
  src/routes/telemetryRoutes.js    GET /api/heatmap, POST /api/telemetry, GET /api/devices…/summary|days
  src/middleware/errors.js         erros com código estável (o frontend traduz)
  src/app.js · src/server.js       app (recebe o model por injeção) e ponto de entrada
  test/                            node:test, sem rede (model falso)
frontend/
  src/services/                    cliente HTTP e endpoints
  src/models/                      Heatmap, Summary, Stations, Archive, Risk, Trend (24 h), Energy (puros, testados)
  src/controllers/                 hooks: Dashboard, HeatmapView, Archive, Trend, Energy
  src/views/                       DashboardLayout (abas), SummaryCards, StationsView, TrendChartView,
                                   DeviceHeatmapView, EnergyView, DailyArchiveView, guias.js + parts/ (ícones, medidor, guia)
  src/styles/tokens.css            tokens de design (cores, tipografia, raios, sombras; claro e escuro)
  src/styles/base.css · painel.css componentes reutilizáveis e layout responsivo
  src/main.jsx                     liga controllers às views
supabase/schema.sql                tabelas, RLS, registrar_leitura
supabase/migrations/002_mapa_calor.sql  agregação horária
supabase/migrations/003_fechamento_diario.sql  leituras_horarias, resumo_diario, consolidar/arquivar
firmware/sentinelas_da_serra/      código do ESP32 (Arduino IDE)
render.yaml                        blueprint do Render (API)
.github/workflows/painel.yml       testes + build + deploy do painel no Pages
.github/workflows/fechamento.yml   fechamento diário de madrugada (relatórios no ramo `arquivo`)
```

### Decisões

- **Agregação no banco.** 31 dias de leituras a cada 5 min são ~9 mil linhas; o Supabase
  devolve no máximo 1000 por resposta. A função `mapa_calor` entrega no máximo 744 (31 × 24).
- **Escrita só pela função `registrar_leitura`.** O backend usa a chave publicável (RLS só
  permite ler); quem autoriza a escrita é a `device_key` conferida dentro do banco. Nenhum
  segredo fica no Render.
- **Models puros.** `HeatmapGrid` (backend) e `HeatmapModel` (frontend) recebem "agora" por
  parâmetro e não fazem rede: são testados sem servidor.
- **Estados explícitos no mapa:** carregando, servidor acordando (plano gratuito do Render
  dorme após 15 min), erro com "tentar de novo", vazio, dados insuficientes (< 24 h com
  leitura) e pronto. Horas futuras, horas sem leitura e horas incompletas (< 6 leituras,
  textura listrada) são visualmente distintas.
- **Cores com função.** Risco usa a paleta de 5 níveis validada para daltonismo, sempre com
  ícone e rótulo. Temperatura e umidade usam rampas de um só tom (validadas: luminosidade
  monótona, degraus visíveis, contraste com o fundo) em 6 classes de limites redondos.

### Painel

- **Abas:** Visão geral, Estações, Mapa de calor, Energia, Diário e Arquivo. A aba fica no endereço
  (`#mapa`, `#energia`...), então dá para mandar o link de uma aba; o voltar do navegador
  troca de aba e as setas do teclado andam entre elas.
- **Explicação em cada aba** (`views/guias.js`): o que a aba mostra e como ler cada parte.
  Começa escondida (faixa "Como ler esta aba"); quem abre ou fecha, fica salvo no navegador.
- **Visão geral:** indicadores, gráfico das últimas 24 h (uma barra por hora, cor = nível de
  risco) e, ao lado, o medidor de risco e o status da estação.
- **Várias estações:** cada ESP32 se identifica pelo MAC e se cadastra sozinho na primeira
  leitura (nome "Sentinela" + final do MAC), com a mesma chave de dispositivo. A aba
  **Estações** mostra todas lado a lado (no ar primeiro, maior risco no topo); "Abrir painel
  desta estação" troca a estação de todas as abas e fica no endereço (`?estacao=MAC`).
  Para adicionar uma: grave o mesmo firmware e configure o Wi-Fi pelo portal ESP32-Setup.
- **Responsivo:** 1 coluna no celular (< 720 px), 2 no tablet, coluna lateral no desktop
  (≥ 1100 px). Tema claro e escuro pelos tokens, seguindo o sistema.
- **Energia e custo:** hoje é uma **estimativa**: corrente média de cada componente
  (ESP32 com Wi-Fi, placa, DHT22) × 5 V ÷ eficiência da fonte = potência na tomada, vezes as
  horas no ar (cada leitura prova 5 min ligada). O custo usa a tarifa digitada no painel
  (guardada no navegador). Se a API passar a mandar `energiaWh` por dia em
  `/api/devices/:id/days` (ex.: medidor INA219 no 5 V), o `EnergyModel` usa o valor medido e
  o painel marca a fonte como "medido", sem mudar a tela.

## Rodar localmente

```bash
cd backend && cp .env.example .env && npm install && npm run dev    # http://localhost:3000
cd frontend && npm install && npm run dev                            # http://localhost:5173
# sem backend local: API_ALVO=https://sentinelas-da-serra-api.onrender.com npm run dev
npm test   # em cada pasta
```

## Banco (Supabase)

1. Rode `supabase/schema.sql` e depois as migrações `002_mapa_calor.sql` e
   `003_fechamento_diario.sql` no SQL Editor. A 003 cria a `arquivo_key`; copie o valor com
   `select valor from privado.config where chave = 'arquivo_key';` e salve como segredo
   `ARQUIVO_KEY` em Settings → Secrets and variables → Actions do repositório.
2. Gere a chave dos dispositivos (fica no schema `privado`, fora da API):
   ```sql
   insert into privado.config (chave, valor)
   values ('device_key', encode(extensions.gen_random_bytes(24), 'hex'))
   on conflict (chave) do nothing;
   ```

Para dar nome e local a uma estação:
```sql
update dispositivos set nome = 'Mirante do Pico', localidade = 'Serra da Mantiqueira'
where device_id = 'B8:BB:11:5A:45:4C';
```

## Firmware (ESP32 DevKit V1)

1. Arduino IDE 2 + pacote **esp32 by Espressif 3.x**, placa **ESP32 Dev Module**.
2. Biblioteca: *WiFiManager* (tzapu). O DHT22 é lido pelo próprio firmware, com limite de tempo em cada espera (um sensor com defeito vira aviso 999, sem travar a placa).
3. Copie `secrets.example.h` para `secrets.h` e preencha (o `secrets.h` não vai para o GitHub).
4. DHT22: VCC→3V3, DATA→GPIO4, GND→GND, resistor de 4,7 kΩ entre DATA e VCC.
5. Grave, conecte o celular na rede **ESP32-Setup** (senha `12345678`) e escolha o Wi-Fi 2,4 GHz.

Sinais que viram eventos: `555.555` ativação na rede, `666` reinício por watchdog,
`777` 12 falhas do sensor, `999` uma leitura falhou.

> **Certificados:** `root_ca.h` confia na GlobalSign Root CA (até 28/01/2028) e na ISRG Root X1
> (até 2035). Antes de 2028, atualize com a raiz em uso pelo Supabase e pelo Render.

## Risco de incêndio

`I = U/20 + (27 − T)/10`: Baixo ≥ 4,0 · Moderado 3,0–4,0 · Alto 2,5–3,0 · Muito alto 2,0–2,5 · Crítico < 2,0.
É um indicador da condição do ar; não substitui os alertas da Defesa Civil e do INPE.
