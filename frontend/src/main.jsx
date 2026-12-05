// Raiz do app: liga os controllers (hooks) as views. E o unico lugar onde
// controller e view se encontram.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { useDashboardController } from './controllers/DashboardController.js';
import { useHeatmapController } from './controllers/HeatmapViewController.js';
import { useArchiveController } from './controllers/ArchiveController.js';
import { DashboardLayout } from './views/DashboardLayout.jsx';
import { MetricSummaryView } from './views/MetricSummaryView.jsx';
import { DeviceHeatmapView } from './views/DeviceHeatmapView.jsx';
import { EventLogView } from './views/parts/EventLogView.jsx';
import { DailyArchiveView } from './views/DailyArchiveView.jsx';
import './styles/layout.css';

function Painel() {
  const painel = useDashboardController();
  const mapa = useHeatmapController(painel.deviceId, painel.agora);
  const arquivo = useArchiveController(painel.deviceId);
  const { resumo } = painel;

  return (
    <DashboardLayout
      painel={painel}
      resumo={{
        modelo: resumo.modelo,
        view: (
          <MetricSummaryView
            status={painel.statusGeral === 'pronto' ? resumo.status : painel.statusGeral}
            modelo={resumo.modelo}
            erro={resumo.erro}
            onTentarDeNovo={resumo.tentarDeNovo}
          />
        ),
      }}
      mapa={<DeviceHeatmapView {...mapa} />}
      diario={<EventLogView eventos={resumo.modelo?.eventos} />}
      arquivo={<DailyArchiveView {...arquivo} />}
    />
  );
}

createRoot(document.getElementById('raiz')).render(
  <StrictMode>
    <Painel />
  </StrictMode>,
);
