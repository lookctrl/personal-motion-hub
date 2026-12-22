import { Navigate, Route, Routes } from "react-router-dom";
import { WorkbenchLayout } from "./components/WorkbenchLayout";
import { CollectedPage } from "./pages/CollectedPage";
import { FontsPage } from "./pages/FontsPage";
import { MotionsPage } from "./pages/MotionsPage";
import { OverviewPage } from "./pages/OverviewPage";
import { SoundsPage } from "./pages/SoundsPage";
import { StylesPage } from "./pages/StylesPage";
import { WorksPage } from "./pages/WorksPage";

export default function App() {
  return (
    <Routes>
      <Route element={<WorkbenchLayout />}>
        <Route path="/" element={<OverviewPage />} />
        <Route path="/motions" element={<MotionsPage />} />
        <Route path="/styles" element={<StylesPage />} />
        <Route path="/fonts" element={<FontsPage />} />
        <Route path="/sounds" element={<SoundsPage />} />
        <Route path="/works" element={<WorksPage />} />
        <Route path="/collected" element={<CollectedPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
