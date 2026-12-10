// Raiz do app: liga os controllers (hooks) as views. E o unico lugar onde
// controller e view se encontram.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { useDashboardController } from './controllers/DashboardController.js';
import { useHeatmapController } from './controllers/HeatmapViewController.js';
import { useArchiveController } from './controllers/ArchiveController.js';
import { useTrendController } from './controllers/TrendController.js';
import { useEnergyController } from './controllers/EnergyController.js';
import { DashboardLayout } from './views/DashboardLayout.jsx';
import { KpiTilesView, RiskCardView, StationStatusView } from './views/SummaryCards.jsx';
import { TrendChartView } from './views/TrendChartView.jsx';
import { DeviceHeatmapView } from './views/DeviceHeatmapView.jsx';
import { EnergyView } from './views/EnergyView.jsx';
import { EventLogView } from './views/parts/EventLogView.jsx';
import { DailyArchiveView } from './views/DailyArchiveView.jsx';
import { StationsView } from './views/StationsView.jsx';
import './styles/tokens.css';
import './styles/base.css';
import './styles/painel.css';

function Painel() {
  const painel = useDashboardController();
  const mapa = useHeatmapController(painel.deviceId, painel.agora);
  const tendencia = useTrendController(mapa, painel.agora);
  const arquivo = useArchiveController(painel.deviceId);
  const energia = useEnergyController({
    diasFechados: arquivo.bruto,
    leituras24h: painel.resumo.leituras24h,
    carregando: arquivo.estado === 'carregando',
  });
  const { resumo } = painel;
  const statusResumo = painel.statusGeral === 'pronto' ? resumo.status : painel.statusGeral;
  const cartoesResumo = { status: statusResumo, modelo: resumo.modelo, erro: resumo.erro, onTentarDeNovo: resumo.tentarDeNovo };

  return (
    <DashboardLayout
      painel={painel}
      nomeEstacao={resumo.modelo?.nome}
      slots={{
        status: resumo.modelo?.status,
        eventos: resumo.modelo?.eventos?.length || 0,
        estacoes: <StationsView modelo={painel.todas} onAbrir={painel.selecionar} />,
        totalEstacoes: painel.todas.total,
        kpis: <KpiTilesView {...cartoesResumo} />,
        tendencia: <TrendChartView {...tendencia} />,
        risco: <RiskCardView {...cartoesResumo} />,
        estacao: <StationStatusView {...cartoesResumo} />,
        mapa: <DeviceHeatmapView {...mapa} />,
        energia: <EnergyView {...energia} />,
        diario: <EventLogView eventos={resumo.modelo?.eventos} carregando={!resumo.modelo && statusResumo !== 'erro'} />,
        arquivo: <DailyArchiveView {...arquivo} />,
      }}
    />
  );
}

createRoot(document.getElementById('raiz')).render(
  <StrictMode>
    <Painel />
  </StrictMode>,
);
