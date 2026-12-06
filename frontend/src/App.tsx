import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { ToastProvider } from "./components/ui";
import { Layout } from "./components/Layout";
import { DashboardPage } from "./pages/DashboardPage";
import { DatasheetReaderPage } from "./pages/DatasheetReaderPage";
import { CalculatorsPage } from "./pages/CalculatorsPage";
import { PcbAssistantPage } from "./pages/PcbAssistantPage";
import { ComponentFinderPage } from "./pages/ComponentFinderPage";
import { ReplacementFinderPage } from "./pages/ReplacementFinderPage";
import { McuPinPlannerPage } from "./pages/McuPinPlannerPage";
import { BomAnalyzerPage } from "./pages/BomAnalyzerPage";
import { ProjectsPage } from "./pages/ProjectsPage";
import { SavedComponentsPage } from "./pages/SavedComponentsPage";
import { SettingsPage } from "./pages/SettingsPage";

const AppRoutes: React.FC = () => {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/datasheets" element={<DatasheetReaderPage />} />
        <Route path="/calculators" element={<CalculatorsPage />} />
        <Route path="/pcb" element={<PcbAssistantPage />} />
        <Route path="/components" element={<ComponentFinderPage />} />
        <Route path="/replacements" element={<ReplacementFinderPage />} />
        <Route path="/mcu-planner" element={<McuPinPlannerPage />} />
        <Route path="/bom" element={<BomAnalyzerPage />} />
        <Route path="/projects" element={<ProjectsPage />} />
        <Route path="/saved-components" element={<SavedComponentsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
};

export function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

export default App;
