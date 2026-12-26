import React, { useState } from 'react';
import {
  LayoutDashboard,
  PlusCircle,
  CheckSquare,
  UserCircle,
  LogOut,
  RotateCcw,
  Menu,
  X,
  ArrowLeftRight,
  ShieldAlert,
} from 'lucide-react';
import { AppPage, DemoUser } from '../types';
import { MedLinkLogo } from './Badges';
import { DEMO_USERS, ORGANISATIONS } from '../data/seedData';

interface AppShellProps {
  currentUser: DemoUser;
  currentPage: AppPage;
  openTaskCount: number;
  awaitingInfoCount: number;
  onNavigate: (page: AppPage) => void;
  onSwitchUser: (user: DemoUser) => void;
  onLogout: () => void;
  onResetDemo: () => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  currentUser,
  currentPage,
  openTaskCount,
  awaitingInfoCount,
  onNavigate,
  onSwitchUser,
  onLogout,
  onResetDemo,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);

  const userOrg = ORGANISATIONS.find((o) => o.id === currentUser.organisationId);
  const isPatient = currentUser.role === 'patient';

  const navItems: Array<{
    id: AppPage;
    label: string;
    icon: React.ReactNode;
    badge?: number;
    badgeTone?: 'amber' | 'teal';
  }> = isPatient
    ? [
        {
          id: 'patient',
          label: 'My Handoff Progress',
          icon: <UserCircle className="h-4 w-4" />,
        },
      ]
    : [
        {
          id: 'dashboard',
          label: 'Dashboard',
          icon: <LayoutDashboard className="h-4 w-4" />,
          badge: awaitingInfoCount > 0 ? awaitingInfoCount : undefined,
          badgeTone: 'amber',
        },
        {
          id: 'create',
          label: 'Create Handoff',
          icon: <PlusCircle className="h-4 w-4" />,
        },
        {
          id: 'tasks',
          label: 'Outstanding Tasks',
          icon: <CheckSquare className="h-4 w-4" />,
          badge: openTaskCount > 0 ? openTaskCount : undefined,
          badgeTone: 'teal',
        },
        {
          id: 'patient',
          label: 'Patient View Preview',
          icon: <UserCircle className="h-4 w-4" />,
        },
      ];

  const handleNav = (page: AppPage) => {
    onNavigate(page);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-navy-900 text-white no-print">
        <div className="flex h-16 items-center px-5 border-b border-navy-700/80">
          <button
            onClick={() => handleNav(isPatient ? 'patient' : 'dashboard')}
            className="text-left focus:outline-none"
          >
            <MedLinkLogo dark />
          </button>
        </div>

        {/* Active Organisation / Account Summary */}
        <div className="px-4 py-4 border-b border-navy-700/80">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-navy-300">
            {isPatient ? 'Patient Portal' : 'Active Organisation'}
          </div>
          <div className="mt-1 text-sm font-semibold text-white leading-snug">
            {userOrg ? userOrg.name : 'Maya Rao'}
          </div>
          <div className="mt-0.5 text-xs text-navy-300">
            {userOrg ? userOrg.department : 'Read-only authorized view'}
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const isActive =
              currentPage === item.id ||
              (item.id === 'dashboard' && currentPage === 'detail');
            return (
              <button
                key={item.id}
                onClick={() => handleNav(item.id)}
                className={`w-full flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-teal-600 text-white shadow-sm'
                    : 'text-navy-100 hover:bg-navy-800 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {item.icon}
                  {item.label}
                </span>
                {item.badge !== undefined && (
                  <span
                    className={`inline-flex items-center justify-center rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : item.badgeTone === 'amber'
                        ? 'bg-amber-400/20 text-amber-200'
                        : 'bg-teal-400/20 text-teal-200'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Demo Mode Safety Footer */}
        <div className="px-4 py-3 mx-3 mb-3 rounded-lg bg-navy-800/80 border border-navy-700">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
            Fictional Demo Mode
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-navy-200">
            Coordination tool only. Not for clinical diagnosis, treatment, or real patient records.
          </p>
        </div>

        {/* User Profile & Reset */}
        <div className="px-3 pb-4 pt-2 border-t border-navy-700/80 space-y-1">
          <div className="flex items-center gap-2.5 px-2 py-1.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-500/20 border border-teal-400/40 text-xs font-bold text-teal-200">
              {currentUser.avatarInitials}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-semibold text-white">
                {currentUser.name}
              </div>
              <div className="truncate text-[11px] text-navy-300">
                {currentUser.role === 'referring_clinic'
                  ? 'Referring Clinic'
                  : currentUser.role === 'receiving_hospital'
                  ? 'Receiving Hospital'
                  : 'Patient'}
              </div>
            </div>
          </div>

          <button
            onClick={onResetDemo}
            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-navy-200 hover:bg-navy-800 hover:text-white transition"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Demo Data
          </button>
          <button
            onClick={onLogout}
            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-navy-200 hover:bg-navy-800 hover:text-white transition"
          >
            <LogOut className="h-3.5 w-3.5" />
            Switch Account / Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Utility Header */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-slate-200 flex items-center justify-between gap-3 px-4 sm:px-6 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="lg:hidden">
              <MedLinkLogo compact />
            </div>
            <div className="hidden sm:flex items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 whitespace-nowrap">
                <span className="h-1.5 w-1.5 rounded-full bg-teal-500" />
                {userOrg ? userOrg.name : 'Patient Progress View'}
              </span>
              <span className="hidden md:inline-flex items-center rounded-full bg-amber-50 border border-amber-200 px-2.5 py-1 text-[11px] font-medium text-amber-800 whitespace-nowrap">
                Simulated AI · Fictional Data
              </span>
            </div>
          </div>

          {/* Quick Role Switcher for Hackathon Demos */}
          <div className="relative flex items-center gap-2">
            <button
              onClick={() => setSwitcherOpen((prev) => !prev)}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition shadow-sm"
            >
              <ArrowLeftRight className="h-3.5 w-3.5 text-teal-600" />
              <span className="hidden sm:inline">Switch Role:</span>
              <span className="font-semibold text-navy-900">
                {currentUser.name.split(' ').slice(-1)[0]}
              </span>
            </button>

            {switcherOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setSwitcherOpen(false)}
                />
                <div className="absolute right-0 top-11 z-50 w-72 rounded-xl border border-slate-200 bg-white p-2 shadow-panel">
                  <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Demo Perspective Switcher
                  </div>
                  {DEMO_USERS.map((u) => {
                    const active = u.id === currentUser.id;
                    const org = ORGANISATIONS.find((o) => o.id === u.organisationId);
                    return (
                      <button
                        key={u.id}
                        onClick={() => {
                          onSwitchUser(u);
                          setSwitcherOpen(false);
                        }}
                        className={`w-full text-left flex items-start gap-2.5 rounded-lg p-2.5 transition ${
                          active ? 'bg-teal-50 border border-teal-200' : 'hover:bg-slate-50 border border-transparent'
                        }`}
                      >
                        <div
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                            active
                              ? 'bg-teal-600 text-white'
                              : 'bg-navy-100 text-navy-800'
                          }`}
                        >
                          {u.avatarInitials}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-slate-900">
                            {u.name}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {org ? org.name : 'Patient Read-Only View'}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                  <div className="mt-1 pt-1 border-t border-slate-100">
                    <button
                      onClick={() => {
                        setSwitcherOpen(false);
                        onResetDemo();
                      }}
                      className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset Demo Data
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </header>

        {/* Mobile Slide-Over Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-navy-950/60 backdrop-blur-sm"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-navy-900 text-white shadow-2xl">
              <div className="flex h-16 items-center justify-between px-4 border-b border-navy-700">
                <MedLinkLogo dark />
                <button
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg p-1.5 text-navy-200 hover:bg-navy-800"
                  aria-label="Close navigation menu"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="flex-1 px-3 py-4 space-y-1">
                {navItems.map((item) => {
                  const isActive =
                    currentPage === item.id ||
                    (item.id === 'dashboard' && currentPage === 'detail');
                  return (
                    <button
                      key={item.id}
                      onClick={() => handleNav(item.id)}
                      className={`w-full flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-sm font-medium ${
                        isActive
                          ? 'bg-teal-600 text-white'
                          : 'text-navy-100 hover:bg-navy-800'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        {item.icon}
                        {item.label}
                      </span>
                      {item.badge !== undefined && (
                        <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] tabular-nums">
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
              <div className="px-3 pb-5 pt-3 border-t border-navy-700 space-y-1">
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onResetDemo();
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-navy-200 hover:bg-navy-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Demo Data
                </button>
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onLogout();
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-navy-200 hover:bg-navy-800"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Switch Account / Sign Out
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main Workspace Body */}
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 max-w-7xl w-full mx-auto">
          {children}
        </main>

        {/* Subtle Safety Footer */}
        <footer className="border-t border-slate-200 bg-white px-4 py-3 sm:px-6 lg:px-8 text-[11px] text-slate-500 no-print">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
            <span>
              <strong className="text-slate-700">MedLink</strong> — Making every healthcare handoff count.
            </span>
            <span>
              Hackathon MVP · Fictional patient data only · Coordination tool, not a diagnostic or treatment system.
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
};
