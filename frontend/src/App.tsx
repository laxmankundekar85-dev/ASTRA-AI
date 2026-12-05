import { Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { MissionLayout } from "./layouts/MissionLayout";
import { OverviewPage } from "./pages/OverviewPage";
import { ToastProvider } from "./components/ToastProvider";
import { RegionProvider } from "./context/RegionContext";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { lazyWithRetry } from "./utils/lazyWithRetry";

const Earth3DPage = lazyWithRetry(() => import("./pages/Earth3DPage").then((m) => ({ default: m.Earth3DPage })));
const AtmospherePage = lazyWithRetry(() => import("./modules/atmosphere/AtmospherePage").then((m) => ({ default: m.AtmospherePage })));
const DisasterPage = lazyWithRetry(() => import("./modules/disaster/DisasterPage").then((m) => ({ default: m.DisasterPage })));
const AgriculturePage = lazyWithRetry(() => import("./modules/agriculture/AgriculturePage").then((m) => ({ default: m.AgriculturePage })));
const EnergyPage = lazyWithRetry(() => import("./modules/energy/EnergyPage").then((m) => ({ default: m.EnergyPage })));
const ExplorerPage = lazyWithRetry(() => import("./modules/explorer/ExplorerPage").then((m) => ({ default: m.ExplorerPage })));
const SpaceDebrisPage = lazyWithRetry(() => import("./modules/v2/SpaceDebrisPage").then((m) => ({ default: m.SpaceDebrisPage })));
const OceanPage = lazyWithRetry(() => import("./modules/v2/OceanPage").then((m) => ({ default: m.OceanPage })));
const SpaceWeatherPage = lazyWithRetry(() => import("./modules/v2/SpaceWeatherPage").then((m) => ({ default: m.SpaceWeatherPage })));
const SettingsPage = lazyWithRetry(() => import("./pages/SecondaryPages").then((m) => ({ default: m.SettingsPage })));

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
                  {/* 10 Core Live Modules */}
                  <Route path="/" element={<OverviewPage />} />
                  <Route path="/earth-3d" element={<Earth3DPage />} />
                  <Route path="/explorer" element={<ExplorerPage />} />

                  <Route path="/atmosphere" element={<AtmospherePage />} />
                  <Route path="/disaster" element={<DisasterPage />} />
                  <Route path="/agriculture" element={<AgriculturePage />} />
                  <Route path="/ocean" element={<OceanPage />} />
                  <Route path="/energy" element={<EnergyPage />} />

                  <Route path="/space-weather" element={<SpaceWeatherPage />} />
                  <Route path="/debris" element={<SpaceDebrisPage />} />

                  {/* Top-Navbar Settings */}
                  <Route path="/settings" element={<SettingsPage />} />

                  {/* Safe Redirects for Legacy / Removed Routes */}
                  <Route path="/alerts" element={<Navigate to="/" replace />} />
                  <Route path="/live-monitoring" element={<Navigate to="/" replace />} />
                  <Route path="/monitoring" element={<Navigate to="/" replace />} />
                  <Route path="/historical-data" element={<Navigate to="/" replace />} />
                  <Route path="/historical" element={<Navigate to="/" replace />} />
                  <Route path="/ai-analytics" element={<Navigate to="/" replace />} />
                  <Route path="/cross-domain" element={<Navigate to="/" replace />} />
                  <Route path="/cascade" element={<Navigate to="/" replace />} />
                  <Route path="/lunar" element={<Navigate to="/" replace />} />
                  <Route path="/space-intelligence" element={<Navigate to="/" replace />} />
                  <Route path="/space" element={<Navigate to="/" replace />} />
                  <Route path="/satellite-health" element={<Navigate to="/" replace />} />
                  <Route path="/mission-planner" element={<Navigate to="/" replace />} />
                  <Route path="/commander" element={<Navigate to="/" replace />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Suspense>
            </ErrorBoundary>
          </MissionLayout>
        </BrowserRouter>
      </RegionProvider>
    </ToastProvider>
  );
}
