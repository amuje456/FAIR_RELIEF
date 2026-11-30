import React from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { FairReliefProvider, useFairRelief } from './context/FairReliefContext';
import { AppShell } from './components/layout/AppShell';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { ToastContainer } from './components/ui/Primitives';
import { isRouteAllowed } from './auth/permissions';
import {
  AuthLoadingScreen,
  ForgotPasswordScreen,
  LandingScreen,
  SignInScreen,
  SignUpScreen,
} from './pages/AuthPages';
import { OverviewPage } from './pages/OverviewPage';
import { DisastersPage } from './pages/DisastersPage';
import { AffectedAreasPage } from './pages/AffectedAreasPage';
import { RequestsPage } from './pages/RequestsPage';
import { InventoryPage } from './pages/InventoryPage';
import { SmartAllocationPage } from './pages/SmartAllocationPage';
import { ReliefGapsPage } from './pages/ReliefGapsPage';
import { SimulatorPage } from './pages/SimulatorPage';
import { AlternativesPage } from './pages/AlternativesPage';
import { MapPage } from './pages/MapPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { AssistantPage } from './pages/AssistantPage';
import { SettingsPage } from './pages/SettingsPage';
import { ProfilePage } from './pages/ProfilePage';
import { AdminUsersPage } from './pages/AdminUsersPage';

const ActivePageRouter: React.FC = () => {
  const { currentPage } = useFairRelief();
  const { appMode, userProfile } = useAuth();

  const resolvedPage = isRouteAllowed(currentPage, userProfile?.role, appMode)
    ? currentPage
    : 'overview';

  switch (resolvedPage) {
    case 'overview':
      return <OverviewPage />;
    case 'disasters':
      return <DisastersPage />;
    case 'areas':
      return <AffectedAreasPage />;
    case 'requests':
      return <RequestsPage />;
    case 'inventory':
      return <InventoryPage />;
    case 'allocation':
      return <SmartAllocationPage />;
    case 'gaps':
      return <ReliefGapsPage />;
    case 'simulator':
      return <SimulatorPage />;
    case 'alternatives':
      return <AlternativesPage />;
    case 'map':
      return <MapPage />;
    case 'analytics':
      return <AnalyticsPage />;
    case 'assistant':
      return <AssistantPage />;
    case 'settings':
      return <SettingsPage />;
    case 'profile':
      return <ProfilePage />;
    case 'users':
      return <AdminUsersPage />;
    default:
      return <OverviewPage />;
  }
};

const AppRoot: React.FC = () => {
  const { authLoading, appMode } = useAuth();

  if (authLoading) {
    return <AuthLoadingScreen />;
  }

  if (appMode === 'landing') {
    return <LandingScreen />;
  }
  if (appMode === 'signin') {
    return <SignInScreen />;
  }
  if (appMode === 'signup') {
    return <SignUpScreen />;
  }
  if (appMode === 'forgot-password') {
    return <ForgotPasswordScreen />;
  }

  return (
    <AppShell>
      <ActivePageRouter />
    </AppShell>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <FairReliefProvider>
          <AppRoot />
          <ToastContainer />
        </FairReliefProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}

