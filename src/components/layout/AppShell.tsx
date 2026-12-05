import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  BookOpen,
  QrCode,
  ScanLine,
  Users,
  ArrowLeftRight,
  BookmarkCheck,
  IndianRupee,
  BarChart3,
  Settings,
  Search,
  Bell,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  UserCircle,
  History,
  Library,
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiRequest } from '../../lib/api.ts';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ADMIN_NAV: NavItem[] = [
  { to: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/admin/books', label: 'Books Catalog', icon: BookOpen },
  { to: '/admin/copies', label: 'Physical Copies & QR', icon: QrCode },
  { to: '/admin/scanner', label: 'QR Scanner', icon: ScanLine },
  { to: '/admin/circulation', label: 'Circulation', icon: ArrowLeftRight },
  { to: '/admin/students', label: 'Students', icon: Users },
  { to: '/admin/reservations', label: 'Reservations', icon: BookmarkCheck },
  { to: '/admin/fines', label: 'Fines', icon: IndianRupee },
  { to: '/admin/reports', label: 'Reports & Export', icon: BarChart3 },
  { to: '/admin/settings', label: 'Policy Settings', icon: Settings },
];

const STUDENT_NAV: NavItem[] = [
  { to: '/student/catalogue', label: 'Book Catalogue', icon: Library },
  { to: '/student/borrowings', label: 'My Borrowings', icon: History },
  { to: '/student/reservations', label: 'My Reservations', icon: BookmarkCheck },
  { to: '/student/fines', label: 'My Fines', icon: IndianRupee },
  { to: '/student/profile', label: 'My Profile', icon: UserCircle },
];

export const AppShell: React.FC = () => {
  const { profile, settings, viewMode, setViewMode, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [alerts, setAlerts] = useState<{ overdue: number; pendingReservations: number }>({
    overdue: 0,
    pendingReservations: 0,
  });

  const isAdminMode = profile?.role === 'admin' && viewMode === 'admin';
  const navItems = isAdminMode ? ADMIN_NAV : STUDENT_NAV;

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!profile) return;
    let active = true;
    const loadAlerts = async () => {
      try {
        if (profile.role === 'admin') {
          const stats = await apiRequest<{
            kpis: { overdueBooks: number; pendingReservations: number };
          }>('/api/dashboard/stats');
          if (active) {
            setAlerts({
              overdue: stats.kpis.overdueBooks,
              pendingReservations: stats.kpis.pendingReservations,
            });
          }
        } else {
          const res = await apiRequest<{
            items: Array<{ status: string; overdueDays: number }>;
          }>('/api/borrowings?status=current');
          if (active) {
            setAlerts({
              overdue: res.items.filter((i) => i.overdueDays > 0).length,
              pendingReservations: 0,
            });
          }
        }
      } catch {
        // Silent fallback on background alert count
      }
    };
    loadAlerts();
    return () => {
      active = false;
    };
  }, [profile, location.pathname]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    const basePath = isAdminMode ? '/admin/books' : '/student/catalogue';
    navigate(q ? `${basePath}?search=${encodeURIComponent(q)}` : basePath);
  };

  const handleSwitchPortal = () => {
    if (profile?.role !== 'admin') return;
    const next = viewMode === 'admin' ? 'student' : 'admin';
    setViewMode(next);
    navigate(next === 'admin' ? '/admin/dashboard' : '/student/catalogue');
  };

  const totalAlerts = alerts.overdue + alerts.pendingReservations;

  return (
    <div className="min-h-screen flex bg-[#F7F6F2] text-[#0F1F3D]">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden lg:flex flex-col bg-white border-r border-[#0F1F3D]/10 transition-[width] duration-150 shrink-0 no-print ${
          collapsed ? 'w-[72px]' : 'w-[256px]'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-[#0F1F3D]/10">
          {!collapsed && (
            <button
              type="button"
              onClick={() => navigate(isAdminMode ? '/admin/dashboard' : '/student/catalogue')}
              className="font-display text-lg font-bold tracking-tight text-[#0F1F3D] whitespace-nowrap"
            >
              LIBRIX
            </button>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="p-2 rounded-lg text-[#5B677D] hover:text-[#0F1F3D] hover:bg-[#F7F6F2] transition-colors ml-auto"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                title={collapsed ? item.label : undefined}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#0F1F3D] text-white'
                      : 'text-[#5B677D] hover:text-[#0F1F3D] hover:bg-[#F7F6F2]'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#0F1F3D]/10 space-y-2">
          {profile?.role === 'admin' && !collapsed && (
            <button
              type="button"
              onClick={handleSwitchPortal}
              className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium border border-[#0F1F3D]/12 text-[#0F1F3D] hover:bg-[#F7F6F2] transition-colors"
            >
              <span>{viewMode === 'admin' ? 'Open Student Portal' : 'Return to Admin'}</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#C2592B]" />
            </button>
          )}
          <div className={`flex items-center ${collapsed ? 'justify-center' : 'justify-between px-2'} py-1`}>
            {!collapsed && (
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#0F1F3D] truncate">
                  {profile?.fullName}
                </p>
                <p className="text-[11px] text-[#5B677D] truncate">
                  {profile?.role === 'admin' ? 'Administrator' : profile?.usn || 'Student'}
                </p>
              </div>
            )}
            <button
              type="button"
              onClick={logout}
              className="p-2 rounded-lg text-[#5B677D] hover:text-[#B91C1C] hover:bg-[#F7F6F2] transition-colors shrink-0"
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-[#0F1F3D]/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[82vw] bg-white h-full flex flex-col border-r border-[#0F1F3D]/10 z-10">
            <div className="h-14 px-4 flex items-center justify-between border-b border-[#0F1F3D]/10">
              <span className="font-display text-lg font-bold text-[#0F1F3D]">LIBRIX</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 text-[#5B677D] hover:text-[#0F1F3D]"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3 py-3 rounded-lg text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-[#0F1F3D] text-white'
                          : 'text-[#5B677D] hover:text-[#0F1F3D] hover:bg-[#F7F6F2]'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
            <div className="p-4 border-t border-[#0F1F3D]/10 space-y-3">
              {profile?.role === 'admin' && (
                <button
                  type="button"
                  onClick={handleSwitchPortal}
                  className="w-full py-2.5 px-3 text-xs font-medium border border-[#0F1F3D]/15 rounded-lg text-[#0F1F3D] hover:bg-[#F7F6F2]"
                >
                  {viewMode === 'admin' ? 'Switch to Student Portal' : 'Switch to Admin Console'}
                </button>
              )}
              <button
                type="button"
                onClick={logout}
                className="w-full py-2.5 px-3 text-xs font-medium text-[#B91C1C] border border-[#B91C1C]/20 rounded-lg hover:bg-[#B91C1C]/5 flex items-center justify-center gap-2"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navigation Bar */}
        <header className="h-16 bg-white border-b border-[#0F1F3D]/10 px-4 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-1 rounded-lg text-[#0F1F3D] hover:bg-[#F7F6F2]"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="lg:hidden font-display font-bold text-base text-[#0F1F3D] whitespace-nowrap">
              LIBRIX
            </span>
            <p className="hidden md:block text-xs text-[#5B677D] truncate">
              {settings?.libraryName || 'LIBRIX Central Academic Library'}
            </p>
          </div>

          <form
            onSubmit={handleSearchSubmit}
            className="flex-1 max-w-md hidden sm:flex items-center relative"
          >
            <Search className="w-4 h-4 text-[#5B677D] absolute left-3 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search catalogue by title, author, or ISBN..."
              className="w-full h-9 pl-9 pr-3 text-sm bg-[#F7F6F2] border border-[#0F1F3D]/12 rounded-lg text-[#0F1F3D] placeholder:text-[#5B677D] focus:outline-none focus:border-[#C2592B]"
            />
          </form>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="relative">
              <button
                type="button"
                onClick={() => setAlertsOpen((o) => !o)}
                className="relative p-2 rounded-lg border border-[#0F1F3D]/12 text-[#0F1F3D] hover:bg-[#F7F6F2] transition-colors"
                aria-label="Library alerts"
              >
                <Bell className="w-4 h-4" />
                {totalAlerts > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded bg-[#C2592B] text-white font-mono-tabular text-[10px] font-semibold flex items-center justify-center">
                    {totalAlerts}
                  </span>
                )}
              </button>

              {alertsOpen && (
                <div className="absolute right-0 mt-2 w-72 bg-white border border-[#0F1F3D]/15 rounded-xl shadow-lg p-4 z-40">
                  <div className="flex items-center justify-between pb-2 border-b border-[#0F1F3D]/10">
                    <span className="text-xs font-semibold text-[#0F1F3D]">
                      Circulation Alerts
                    </span>
                    <button
                      type="button"
                      onClick={() => setAlertsOpen(false)}
                      className="text-xs text-[#5B677D] hover:text-[#0F1F3D]"
                    >
                      Close
                    </button>
                  </div>
                  <div className="mt-3 space-y-2.5 text-xs">
                    {alerts.overdue > 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          setAlertsOpen(false);
                          navigate(isAdminMode ? '/admin/circulation?status=overdue' : '/student/borrowings');
                        }}
                        className="w-full text-left p-2.5 rounded-lg bg-[#B91C1C]/5 border border-[#B91C1C]/15 hover:bg-[#B91C1C]/10 transition-colors"
                      >
                        <p className="font-semibold text-[#B91C1C]">
                          {alerts.overdue} Overdue Book{alerts.overdue === 1 ? '' : 's'}
                        </p>
                        <p className="text-[#5B677D] mt-0.5">
                          Review due dates and accrued fines
                        </p>
                      </button>
                    ) : (
                      <p className="text-[#5B677D]">No overdue loans right now.</p>
                    )}

                    {isAdminMode && alerts.pendingReservations > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setAlertsOpen(false);
                          navigate('/admin/reservations');
                        }}
                        className="w-full text-left p-2.5 rounded-lg bg-[#B45309]/5 border border-[#B45309]/15 hover:bg-[#B45309]/10 transition-colors"
                      >
                        <p className="font-semibold text-[#B45309]">
                          {alerts.pendingReservations} Pending Reservation
                          {alerts.pendingReservations === 1 ? '' : 's'}
                        </p>
                        <p className="text-[#5B677D] mt-0.5">
                          Review queue and assign copies
                        </p>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {isAdminMode && (
              <button
                type="button"
                onClick={() => navigate('/admin/scanner')}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-[#C2592B] text-white rounded-lg hover:bg-[#A64820] transition-colors whitespace-nowrap shrink-0"
              >
                <ScanLine className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Scan QR</span>
              </button>
            )}
          </div>
        </header>

        {/* Page Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
