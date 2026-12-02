import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ToastProvider, Skeleton } from "./components/ui";
import { Layout } from "./components/Layout";
import { AuthPage } from "./pages/AuthPage";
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
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <div className="w-full max-w-md space-y-3">
          <Skeleton className="h-10 w-48 mx-auto" />
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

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
