import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Compass,
  FlaskConical,
  LayoutDashboard,
  MapPin,
  Menu,
  Package,
  RefreshCw,
  Scale,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { useFairRelief } from '../../context/FairReliefContext';
import type { PageId } from '../../types/fairrelief';
import { StatusLabel } from '../ui/Primitives';

interface NavItem {
  id: PageId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badgeCount?: number;
}

export const PAGE_TITLES: Record<PageId, string> = {
  overview: 'Operations Overview',
  disasters: 'Disaster Operations',
  areas: 'Affected Areas',
  requests: 'Relief Requests',
  inventory: 'Resource Inventory',
  allocation: 'Smart Allocation Center',
  gaps: 'Relief Gap & Neglect Detector',
  simulator: 'What-If Impact Simulator',
  alternatives: 'Alternative Resource Finder',
  map: 'Geographic Sector Map',
  analytics: 'Analytics & Reports',
  assistant: 'AI Situation Assistant',
  settings: 'System Settings',
};

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    currentPage,
    setCurrentPage,
    disasters,
    activeDisasterId,
    activeDisaster,
    setActiveDisasterId,
    globalSearch,
    setGlobalSearch,
    operationalAlerts,
    reliefGaps,
    activeDisasterRequests,
    settings,
    resetDemoData,
    openAreaDetail,
  } = useFairRelief();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const pendingReqCount = activeDisasterRequests.filter(
    (r) => r.status === 'Pending' || r.status === 'Under Review'
  ).length;
  const criticalGapCount = reliefGaps.filter((g) => g.gapSeverity === 'Critical').length;

  const navItems: NavItem[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'disasters', label: 'Disaster Operations', icon: Activity },
    { id: 'areas', label: 'Affected Areas', icon: MapPin },
    { id: 'requests', label: 'Relief Requests', icon: ClipboardList, badgeCount: pendingReqCount },
    { id: 'inventory', label: 'Resource Inventory', icon: Package },
    { id: 'allocation', label: 'Smart Allocation', icon: Scale },
    { id: 'gaps', label: 'Relief Gap Detector', icon: AlertTriangle, badgeCount: criticalGapCount },
    { id: 'simulator', label: 'What-If Simulator', icon: FlaskConical },
    { id: 'alternatives', label: 'Alternative Resources', icon: RefreshCw },
    { id: 'map', label: 'Tactical Map', icon: Compass },
    { id: 'analytics', label: 'Analytics & Reports', icon: BarChart3 },
    { id: 'assistant', label: 'AI Situation Assistant', icon: Sparkles },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const handleNavClick = (id: PageId) => {
    setCurrentPage(id);
    setMobileOpen(false);
  };

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col bg-sidebar border-r border-line">
      {/* Brand header */}
      <div className="flex h-16 items-center justify-between border-b border-line px-4">
        <button
          type="button"
          onClick={() => handleNavClick('overview')}
          className="flex items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-sky-400"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-sky-500/15 text-sky-400 border border-sky-500/30">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          </div>
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <div className="font-display text-sm font-bold tracking-tight text-ink whitespace-nowrap">
                FAIRRELIEF
              </div>
              <div className="text-[11px] text-muted truncate">Response Intelligence</div>
            </div>
          )}
        </button>

        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="rounded-md p-1.5 text-muted hover:bg-elevated hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden lg:inline-flex rounded-md p-1.5 text-muted hover:bg-elevated hover:text-ink"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}
      </div>

      {/* Navigation items */}
      <nav aria-label="Primary Navigation" className="flex-1 overflow-y-auto px-2.5 py-3 space-y-0.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = currentPage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              title={collapsed && !isMobile ? item.label : undefined}
              className={`group flex w-full items-center justify-between gap-2.5 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap focus:outline-none focus-visible:ring-1 focus-visible:ring-sky-400 ${
                active
                  ? 'bg-sky-500/12 text-sky-400 border border-sky-500/25'
                  : 'text-muted hover:bg-elevated hover:text-ink border border-transparent'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? 'text-sky-400' : 'text-muted group-hover:text-ink'
                  }`}
                />
                {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
              </span>
              {(!collapsed || isMobile) &&
                item.badgeCount !== undefined &&
                item.badgeCount > 0 && (
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      item.id === 'gaps' ? 'text-red-400' : 'text-amber-400'
                    }`}
                  >
                    {item.badgeCount}
                  </span>
                )}
            </button>
          );
        })}
      </nav>

      {/* Bottom coordinator & prototype info */}
      <div className="border-t border-line p-3 space-y-2.5">
        {(!collapsed || isMobile) && (
          <div className="rounded-md bg-elevated/70 px-3 py-2 text-[11px] text-muted">
            <div className="flex items-center justify-between">
              <span className="font-medium text-ink">
                {settings.demoMode ? 'Demo Mode Active' : 'Custom Workspace'}
              </span>
              <span className="font-mono text-[10px] text-sky-400">
                {settings.demoMode ? 'FICTIONAL' : 'LOCAL'}
              </span>
            </div>
            <div className="mt-0.5 text-[11px] text-muted">
              Advisory decision-support only
            </div>
          </div>
        )}

        <div className="flex items-center gap-2.5 px-1">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-elevated border border-line text-muted">
            <User className="h-4 w-4" aria-hidden="true" />
          </div>
          {(!collapsed || isMobile) && (
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-medium text-ink">Coordinator Lead</div>
              <div className="truncate text-[11px] text-muted">Demo Ops Profile</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-canvas text-ink">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-150 ${
          collapsed ? 'w-[68px]' : 'w-[256px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent(false)}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/65"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-64 max-w-[82vw] h-full">
            {renderSidebarContent(true)}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-line bg-sidebar/95 px-4 sm:px-6 backdrop-blur-sm">
          {/* Left: Menu trigger + Page Title + Breadcrumb */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex lg:hidden rounded-md p-2 text-muted hover:bg-elevated hover:text-ink"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[11px] text-muted truncate">
                <span>FAIRRELIEF</span>
                <span aria-hidden="true">/</span>
                <span className="truncate">{activeDisaster?.name ?? 'No Active Disaster'}</span>
              </div>
              <h1 className="truncate font-display text-base font-semibold text-ink">
                {PAGE_TITLES[currentPage]}
              </h1>
            </div>
          </div>

          {/* Right: Search + Active Disaster Selector + Alerts + Profile */}
          <div className="flex items-center gap-2.5 shrink-0">
            {/* Global Search (hidden on very small mobile) */}
            <div className="relative hidden md:block w-52 lg:w-60">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Search areas, requests..."
                aria-label="Global operational search"
                className="w-full rounded-md border border-line bg-canvas py-1.5 pl-8 pr-3 text-xs text-ink placeholder:text-muted focus:border-sky-400 focus:outline-none"
              />
            </div>

            {/* Active Disaster Selector */}
            <select
              aria-label="Select active disaster"
              value={activeDisasterId}
              onChange={(e) => setActiveDisasterId(e.target.value)}
              className="hidden sm:block max-w-[200px] truncate rounded-md border border-line bg-canvas px-2.5 py-1.5 text-xs font-medium text-ink focus:border-sky-400 focus:outline-none"
            >
              {disasters.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.status})
                </option>
              ))}
            </select>

            {/* Notifications Button */}
            <button
              type="button"
              onClick={() => setAlertsOpen(true)}
              aria-label={`Open operational alerts (${operationalAlerts.length})`}
              className="relative inline-flex items-center gap-1.5 rounded-md border border-line bg-canvas px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-elevated whitespace-nowrap shrink-0"
            >
              <Bell className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
              <span className="font-mono tabular-nums">{operationalAlerts.length}</span>
            </button>

            {/* Profile / Demo Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((p) => !p)}
                aria-label="Coordinator menu"
                aria-expanded={profileOpen}
                className="inline-flex items-center gap-2 rounded-md border border-line bg-canvas px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-elevated whitespace-nowrap shrink-0"
              >
                <User className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                <span className="hidden xl:inline">
                  {settings.demoMode ? 'Demo Coordinator' : 'Coordinator'}
                </span>
              </button>

              {profileOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setProfileOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute right-0 z-50 mt-2 w-60 rounded-lg border border-line bg-surface p-2 shadow-2xl">
                    <div className="border-b border-line px-3 py-2">
                      <div className="text-xs font-semibold text-ink">Coordinator Demo Lead</div>
                      <div className="text-[11px] text-muted">
                        {settings.demoMode
                          ? 'Demo Mode · Fictional Dataset'
                          : 'Custom Local Workspace'}
                      </div>
                    </div>
                    <div className="mt-1 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setProfileOpen(false);
                          setCurrentPage('settings');
                        }}
                        className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs text-ink hover:bg-elevated"
                      >
                        <Settings className="h-3.5 w-3.5 text-muted" />
                        System Settings
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setProfileOpen(false);
                          resetDemoData();
                        }}
                        className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs text-sky-400 hover:bg-elevated"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Restore Demo Baseline
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Demo Mode / Advisory Context Bar */}
        {settings.demoMode && (
          <div className="border-b border-line bg-elevated/40 px-4 sm:px-6 py-1.5 flex items-center justify-between gap-2 text-[11px] text-muted">
            <span className="truncate">
              Demo Scenario: Fictional dataset
              <span className="hidden sm:inline">
                {' '}
                ({activeDisaster?.name ?? 'None'}) · Human verification required
              </span>
            </span>
            <button
              type="button"
              onClick={() => setCurrentPage('settings')}
              className="text-sky-400 hover:underline whitespace-nowrap shrink-0"
            >
              Settings
            </button>
          </div>
        )}

        {/* Active Page Viewport */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6">{children}</main>
      </div>

      {/* Alerts Slide-Over Drawer */}
      {alertsOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[1px]">
          <div className="fixed inset-0" onClick={() => setAlertsOpen(false)} aria-hidden="true" />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Operational Alerts"
            className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-line bg-surface shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <div>
                <h2 className="text-sm font-semibold text-ink">
                  Operational Alerts ({operationalAlerts.length})
                </h2>
                <p className="text-xs text-muted">
                  Computed from live shortages, neglect thresholds, and stock levels.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAlertsOpen(false)}
                aria-label="Close alerts drawer"
                className="rounded-md p-1.5 text-muted hover:bg-elevated hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-line px-5">
              {operationalAlerts.length === 0 ? (
                <div className="py-12 text-center text-xs text-muted">
                  No active alerts triggered under current thresholds.
                </div>
              ) : (
                operationalAlerts.map((alert) => (
                  <div key={alert.id} className="py-4 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <StatusLabel status={alert.severity} />
                      {alert.areaName && (
                        <span className="text-[11px] text-muted">{alert.areaName}</span>
                      )}
                    </div>
                    <div className="text-xs font-semibold text-ink">{alert.title}</div>
                    <p className="text-xs text-muted leading-relaxed">{alert.description}</p>
                    <div className="pt-1 flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setAlertsOpen(false);
                          if (alert.areaId) {
                            openAreaDetail(alert.areaId);
                          } else {
                            setCurrentPage(alert.targetPage);
                          }
                        }}
                        className="text-xs font-medium text-sky-400 hover:underline"
                      >
                        Inspect & Take Action
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
