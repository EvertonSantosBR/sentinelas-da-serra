// Monta o app Express. Recebe o model pronto (injecao de dependencia):
// os testes passam um model falso, a producao passa o do Supabase.
import express from 'express';
import cors from 'cors';
import { telemetryRoutes } from './routes/telemetryRoutes.js';
import { rotaNaoEncontrada, tratarErros } from './middleware/errors.js';

export function createApp({ model, origens = [], relogio } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(cors({
    origin: (origem, cb) => cb(null, !origem || origens.includes(origem)),
    methods: ['GET', 'POST'],
    maxAge: 86400,
  }));
  app.use(express.json({ limit: '4kb' }));

  app.get('/api/health', (_req, res) => res.json({ ok: true, agora: new Date().toISOString() }));
  app.use('/api', telemetryRoutes(model, relogio));

  app.use(rotaNaoEncontrada);
  app.use(tratarErros);
  return app;
}
