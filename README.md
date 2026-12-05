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

## Estrutura

```
backend/
  src/config/database.js           ambiente + cliente Supabase (único lugar que lê variáveis)
  src/models/DeviceTelemetryModel.js  todas as consultas ao banco
  src/models/HeatmapGrid.js        monta a grade dia × hora (função pura, testada)
  src/models/RiskScale.js          níveis de risco (mesmos limites do SQL)
  src/models/ClimateMetrics.js     ponto de orvalho, sensação térmica, tendência
  src/controllers/                 Heatmap, Telemetry, Device + validação de entrada
  src/routes/telemetryRoutes.js    GET /api/heatmap, POST /api/telemetry, GET /api/devices…
  src/middleware/errors.js         erros com código estável (o frontend traduz)
  src/app.js · src/server.js       app (recebe o model por injeção) e ponto de entrada
  test/                            node:test, sem rede (model falso)
frontend/
  src/services/                    cliente HTTP e endpoints
  src/models/                      HeatmapModel, SummaryModel, RiskModel (puros, testados)
  src/controllers/                 hooks: DashboardController, HeatmapViewController
  src/views/                       DashboardLayout, MetricSummaryView, DeviceHeatmapView + parts/
  src/styles/layout.css            identidade visual e rampas de cor validadas
  src/main.jsx                     liga controllers às views
supabase/schema.sql                tabelas, RLS, registrar_leitura
supabase/migrations/002_mapa_calor.sql  agregação horária
firmware/sentinelas_da_serra/      código do ESP32 (Arduino IDE)
render.yaml                        blueprint do Render (API)
.github/workflows/painel.yml       testes + build + deploy do painel no Pages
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

## Rodar localmente

```bash
cd backend && cp .env.example .env && npm install && npm run dev    # http://localhost:3000
cd frontend && npm install && npm run dev                            # http://localhost:5173
npm test   # em cada pasta
```

## Banco (Supabase)

1. Rode `supabase/schema.sql` e depois `supabase/migrations/002_mapa_calor.sql` no SQL Editor.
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
2. Bibliotecas: *WiFiManager* (tzapu), *DHT sensor library* e *Adafruit Unified Sensor*.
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
