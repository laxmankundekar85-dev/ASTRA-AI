import { BrowserRouter, Route, Routes } from "react-router-dom";
import { MissionLayout } from "./layouts/MissionLayout";
import { OverviewPage } from "./pages/OverviewPage";
import { Earth3DPage } from "./pages/Earth3DPage";
import { AtmospherePage } from "./modules/atmosphere/AtmospherePage";
import { DisasterPage } from "./modules/disaster/DisasterPage";
import { AgriculturePage } from "./modules/agriculture/AgriculturePage";
import { EnergyPage } from "./modules/energy/EnergyPage";
import { SpacePage } from "./modules/space/SpacePage";
import { ExplorerPage } from "./modules/explorer/ExplorerPage";
import { SpaceDebrisPage } from "./modules/v2/SpaceDebrisPage";
import { MissionPlannerPage } from "./modules/v2/MissionPlannerPage";
import { LunarPage } from "./modules/v2/LunarPage";
import { OceanPage } from "./modules/v2/OceanPage";
import { SpaceWeatherPage } from "./modules/v2/SpaceWeatherPage";
import { SatelliteHealthPage } from "./modules/v2/SatelliteHealthPage";
import { CascadePage, CommanderPage } from "./modules/v2/CascadeAndCommanderPages";
import {
  AiAnalyticsPage,
  AlertsPage,
  HistoricalPage,
  MonitoringPage,
  SettingsPage,
} from "./pages/SecondaryPages";
import { ToastProvider } from "./components/ToastProvider";
import { RegionProvider } from "./context/RegionContext";
import { ErrorBoundary } from "./components/ErrorBoundary";

export default function App() {
  return (
    <ToastProvider>
      <RegionProvider>
        <BrowserRouter>
          <MissionLayout>
            <ErrorBoundary fallbackTitle="Module Recovery Mode">
              <Routes>
                <Route path="/" element={<OverviewPage />} />
                <Route path="/earth-3d" element={<Earth3DPage />} />
                <Route path="/explorer" element={<ExplorerPage />} />
                <Route path="/space" element={<SpacePage />} />
                <Route path="/lunar" element={<LunarPage />} />

                <Route path="/atmosphere" element={<AtmospherePage />} />
                <Route path="/disaster" element={<DisasterPage />} />
                <Route path="/agriculture" element={<AgriculturePage />} />
                <Route path="/ocean" element={<OceanPage />} />
                <Route path="/energy" element={<EnergyPage />} />

                <Route path="/debris" element={<SpaceDebrisPage />} />
                <Route path="/mission-planner" element={<MissionPlannerPage />} />
                <Route path="/satellite-health" element={<SatelliteHealthPage />} />
                <Route path="/space-weather" element={<SpaceWeatherPage />} />

                <Route path="/commander" element={<CommanderPage />} />
                <Route path="/cascade" element={<CascadePage />} />
                <Route path="/monitoring" element={<MonitoringPage />} />
                <Route path="/ai-analytics" element={<AiAnalyticsPage />} />
                <Route path="/historical" element={<HistoricalPage />} />
                <Route path="/alerts" element={<AlertsPage />} />
                <Route path="/settings" element={<SettingsPage />} />
              </Routes>
            </ErrorBoundary>
          </MissionLayout>
        </BrowserRouter>
      </RegionProvider>
    </ToastProvider>
  );
}
