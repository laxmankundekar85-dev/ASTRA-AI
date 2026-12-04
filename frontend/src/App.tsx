import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { MissionLayout } from "./layouts/MissionLayout";
import { OverviewPage } from "./pages/OverviewPage";
import { ToastProvider } from "./components/ToastProvider";
import { RegionProvider } from "./context/RegionContext";
import { ErrorBoundary } from "./components/ErrorBoundary";

const Earth3DPage = lazy(() => import("./pages/Earth3DPage").then((m) => ({ default: m.Earth3DPage })));
const AtmospherePage = lazy(() => import("./modules/atmosphere/AtmospherePage").then((m) => ({ default: m.AtmospherePage })));
const DisasterPage = lazy(() => import("./modules/disaster/DisasterPage").then((m) => ({ default: m.DisasterPage })));
const AgriculturePage = lazy(() => import("./modules/agriculture/AgriculturePage").then((m) => ({ default: m.AgriculturePage })));
const EnergyPage = lazy(() => import("./modules/energy/EnergyPage").then((m) => ({ default: m.EnergyPage })));
const SpacePage = lazy(() => import("./modules/space/SpacePage").then((m) => ({ default: m.SpacePage })));
const ExplorerPage = lazy(() => import("./modules/explorer/ExplorerPage").then((m) => ({ default: m.ExplorerPage })));
const SpaceDebrisPage = lazy(() => import("./modules/v2/SpaceDebrisPage").then((m) => ({ default: m.SpaceDebrisPage })));
const MissionPlannerPage = lazy(() => import("./modules/v2/MissionPlannerPage").then((m) => ({ default: m.MissionPlannerPage })));
const LunarPage = lazy(() => import("./modules/v2/LunarPage").then((m) => ({ default: m.LunarPage })));
const OceanPage = lazy(() => import("./modules/v2/OceanPage").then((m) => ({ default: m.OceanPage })));
const SpaceWeatherPage = lazy(() => import("./modules/v2/SpaceWeatherPage").then((m) => ({ default: m.SpaceWeatherPage })));
const SatelliteHealthPage = lazy(() => import("./modules/v2/SatelliteHealthPage").then((m) => ({ default: m.SatelliteHealthPage })));
const CascadePage = lazy(() => import("./modules/v2/CascadeAndCommanderPages").then((m) => ({ default: m.CascadePage })));
const CommanderPage = lazy(() => import("./modules/v2/CascadeAndCommanderPages").then((m) => ({ default: m.CommanderPage })));
const AiAnalyticsPage = lazy(() => import("./pages/SecondaryPages").then((m) => ({ default: m.AiAnalyticsPage })));
const AlertsPage = lazy(() => import("./pages/SecondaryPages").then((m) => ({ default: m.AlertsPage })));
const HistoricalPage = lazy(() => import("./pages/SecondaryPages").then((m) => ({ default: m.HistoricalPage })));
const MonitoringPage = lazy(() => import("./pages/SecondaryPages").then((m) => ({ default: m.MonitoringPage })));
const SettingsPage = lazy(() => import("./pages/SecondaryPages").then((m) => ({ default: m.SettingsPage })));

function PageFallback() {
  return (
    <div className="glass-panel p-8 flex items-center justify-center gap-3 text-xs font-medium text-[#536579]">
      <span className="w-4 h-4 rounded-full border-2 border-[#2878C7] border-t-transparent animate-spin" />
      Loading intelligence module...
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <RegionProvider>
        <BrowserRouter>
          <MissionLayout>
            <ErrorBoundary fallbackTitle="Module Recovery Mode">
              <Suspense fallback={<PageFallback />}>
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
              </Suspense>
            </ErrorBoundary>
          </MissionLayout>
        </BrowserRouter>
      </RegionProvider>
    </ToastProvider>
  );
}
