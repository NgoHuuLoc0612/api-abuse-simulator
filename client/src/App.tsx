import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Sidebar } from './components/ui/Sidebar';
import { ToastProvider } from './components/ui/Toast';
import { useSSE } from './hooks/useSSE';
import DashboardPage from './pages/DashboardPage';
import { ScenariosListPage, ScenarioDetailPage } from './pages/ScenariosPage';
import AlertsPage from './pages/AlertsPage';
import CampaignsPage from './pages/CampaignsPage';
import WordlistsPage from './pages/WordlistsPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 2000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function AppLayout() {
  useSSE(); // Global SSE connection

  return (
    <div className="flex h-screen overflow-hidden bg-surface-0 grid-bg">
      <Sidebar />
      <main className="flex-1 overflow-y-auto min-w-0">
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/scenarios" element={<ScenariosListPage />} />
          <Route path="/scenarios/new" element={<Navigate to="/scenarios" replace state={{ openModal: true }} />} />
          <Route path="/scenarios/:id" element={<ScenarioDetailPage />} />
          <Route path="/campaigns" element={<CampaignsPage />} />
          <Route path="/alerts" element={<AlertsPage />} />
          <Route path="/wordlists" element={<WordlistsPage />} />
        </Routes>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <ToastProvider>
          <AppLayout />
        </ToastProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
