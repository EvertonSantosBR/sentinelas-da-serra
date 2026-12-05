// Ponto de entrada em producao (Render): le o ambiente e sobe o servidor.
import { lerConfig, criarClienteSupabase } from './config/database.js';
import { DeviceTelemetryModel } from './models/DeviceTelemetryModel.js';
import { createApp } from './app.js';

const config = lerConfig();
const model = new DeviceTelemetryModel(criarClienteSupabase(config));
const app = createApp({ model, origens: config.origens });

app.listen(config.porta, () => {
  console.log(`[api] Sentinelas da Serra ouvindo na porta ${config.porta}`);
});
