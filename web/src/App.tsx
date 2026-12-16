import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { AuthProvider } from './context/AuthContext';
import { PwaProvider } from './context/PwaContext';
import { ConsentLinkPage } from './pages/ConsentLinkPage';
import { CampsPage } from './pages/CampsPage';
import { DonorDashboardPage } from './pages/DonorDashboardPage';
import { LandingPage } from './pages/LandingPage';
import { LegalPage } from './pages/LegalPage';
import { LoginPage } from './pages/LoginPage';
import { NewRequestPage } from './pages/NewRequestPage';
import { OrgPortalPage } from './pages/OrgPortalPage';
import { PublicRequestPage } from './pages/PublicRequestPage';
import { RecurringRegisterPage } from './pages/RecurringRegisterPage';
import { RegisterDonorPage } from './pages/RegisterDonorPage';
import { RequestTrackerPage } from './pages/RequestTrackerPage';
import { RequestsPage } from './pages/RequestsPage';
import { SearchPage } from './pages/SearchPage';
import { SuperAdminLoginPage } from './pages/SuperAdminLoginPage';
import { SuperAdminPage } from './pages/SuperAdminPage';

export function AppRoutes() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/camps" element={<CampsPage />} />
        <Route path="/donor" element={<DonorDashboardPage />} />
        <Route path="/requests" element={<RequestsPage />} />
        <Route path="/requests/:id" element={<RequestTrackerPage />} />
        <Route path="/request/new" element={<NewRequestPage />} />
        <Route path="/recurring/new" element={<RecurringRegisterPage />} />
        <Route path="/register-donor" element={<RegisterDonorPage />} />
        <Route path="/r/:id" element={<PublicRequestPage />} />
        <Route path="/terms" element={<LegalPage kind="terms" />} />
        <Route path="/privacy" element={<LegalPage kind="privacy" />} />
        <Route path="/consent/:token" element={<ConsentLinkPage />} />
        <Route path="/org" element={<OrgPortalPage />} />
        <Route path="/superadmin" element={<SuperAdminLoginPage />} />
        <Route path="/admin" element={<SuperAdminPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}

export function AppProviders({
  children,
  queryClient,
}: {
  children: React.ReactNode;
  queryClient?: QueryClient;
}) {
  const [client] = useState(
    () =>
      queryClient ??
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: 1,
            staleTime: 10_000,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={client}>
      <PwaProvider>
        <AuthProvider>{children}</AuthProvider>
      </PwaProvider>
    </QueryClientProvider>
  );
}

export default function App() {
  return (
    <AppProviders>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AppProviders>
  );
}
