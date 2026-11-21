import React from 'react';
import { FairReliefProvider, useFairRelief } from './context/FairReliefContext';
import { AppShell } from './components/layout/AppShell';
import { ToastContainer } from './components/ui/Primitives';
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

const ActivePageRouter: React.FC = () => {
  const { currentPage } = useFairRelief();

  switch (currentPage) {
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
    default:
      return <OverviewPage />;
  }
};

export default function App() {
  return (
    <FairReliefProvider>
      <AppShell>
        <ActivePageRouter />
      </AppShell>
      <ToastContainer />
    </FairReliefProvider>
  );
}
