import { lazy } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { WorkbenchLayout } from "./components/WorkbenchLayout";
import { BgmPage } from "./pages/BgmPage";
import { CollectedPage } from "./pages/CollectedPage";
import { FontsPage } from "./pages/FontsPage";
import { MotionsPage } from "./pages/MotionsPage";
import { OverviewPage } from "./pages/OverviewPage";
import { SoundsPage } from "./pages/SoundsPage";
import { StylesPage } from "./pages/StylesPage";
const WorksPage = lazy(() => import("./pages/WorksPage").then((m) => ({ default: m.WorksPage })));

const WorkspacePage = lazy(() => import("./pages/WorkspacePage").then((m) => ({ default: m.WorkspacePage })));
const LegacyPage = lazy(() => import("./pages/WorkspacePage").then((m) => ({ default: m.LegacyPage })));
const SettingsPage = lazy(() => import("./pages/SettingsPage").then((m) => ({ default: m.SettingsPage })));

export default function App() {
  return (
    <Routes>
      <Route element={<WorkbenchLayout />}>
        <Route path="/" element={<OverviewPage />} />
        <Route path="/studio" element={<WorkspacePage />} />
        <Route path="/studio-legacy" element={<LegacyPage />} />
        <Route path="/motions" element={<MotionsPage />} />
        <Route path="/styles" element={<StylesPage />} />
        <Route path="/fonts" element={<FontsPage />} />
        <Route path="/sounds" element={<SoundsPage />} />
        <Route path="/bgm" element={<BgmPage />} />
        <Route path="/works" element={<WorksPage />} />
        <Route path="/collected" element={<CollectedPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
