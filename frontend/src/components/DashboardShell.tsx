import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileText,
  History,
  LogOut,
  Menu,
  MessageSquare,
  UserCircle,
  Users,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

interface DashboardShellProps {
  title: string;
  subtitle?: string;
  employee?: boolean;
  children: React.ReactNode;
}

const DashboardShell: React.FC<DashboardShellProps> = ({ title, subtitle, employee = false, children }) => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const navItems = employee ? [
    { icon: <Activity className="w-5 h-5" />, label: 'Pointage', path: '/employee-dashboard' },
    { icon: <FileText className="w-5 h-5" />, label: 'Mes congés', path: '/employee-dashboard?view=leaves' },
    { icon: <MessageSquare className="w-5 h-5" />, label: 'Avertissements', path: '/employee-dashboard?view=warnings' },
    { icon: <History className="w-5 h-5" />, label: 'Historique', path: '/employee-dashboard?view=history' },
  ] : [
    { icon: <Activity className="w-5 h-5" />, label: 'Dashboard', path: '/dashboard' },
    { icon: <Users className="w-5 h-5" />, label: 'Employés', path: '/employees' },
    { icon: <Calendar className="w-5 h-5" />, label: 'Présences', path: '/attendance' },
    { icon: <FileText className="w-5 h-5" />, label: 'Congés', path: '/dashboard?view=leaves' },
    { icon: <MessageSquare className="w-5 h-5" />, label: 'Avertissements', path: '/dashboard?view=warnings' },
    { icon: <History className="w-5 h-5" />, label: 'Historique', path: '/dashboard?view=history' },
  ];

  const activePath = `${location.pathname}${location.search}`;
  const isActive = (path: string) => (
    path.includes('?') ? activePath === path : location.pathname === path && !location.search
  );
  const activeItem = navItems.find((item) => isActive(item.path)) || navItems[0];
  const handleNavigate = (path: string) => {
    setMobileMenuOpen(false);
    navigate(path);
  };

  return (
    <div className="flex h-screen bg-slate-50 dark:bg-[#202329]">
      <motion.aside
        animate={{ width: sidebarCollapsed ? 80 : 280 }}
        transition={{ duration: 0.3 }}
        className="desktop-dashboard-sidebar fixed left-0 top-16 bottom-0 z-20 hidden flex-col overflow-hidden border-r border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-950 lg:flex"
      >
        <div className="h-16 flex items-center justify-between px-4 border-b border-slate-200 dark:border-slate-700">
          <AnimatePresence mode="wait">
            {!sidebarCollapsed && (
              <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="flex items-center gap-2">
                <img src="/images/RundiCheck.png" alt="RundiCheck Logo" className="logo-mark h-8 w-auto object-contain" />
                <span className="font-bold text-slate-900 dark:text-slate-100 text-lg">RundiCheck</span>
              </motion.div>
            )}
          </AnimatePresence>
          <button onClick={() => setSidebarCollapsed(!sidebarCollapsed)} className="rounded-lg p-2 text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800">
            {sidebarCollapsed ? <ChevronRight className="w-5 h-5" /> : <ChevronLeft className="w-5 h-5" />}
          </button>
        </div>

        <nav className="flex-1 p-4 space-y-2">
          {navItems.map((item) => {
            const active = isActive(item.path);
            return (
              <button
                key={item.path}
                onClick={() => handleNavigate(item.path)}
                className={`w-full flex items-center gap-3 rounded-lg px-3 py-2 transition-colors ${
                  active
                    ? 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300'
                    : 'text-slate-700 hover:bg-indigo-50 hover:text-indigo-600 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                <div className="flex-shrink-0">{item.icon}</div>
                {!sidebarCollapsed && <span className="text-sm font-medium whitespace-nowrap">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4 dark:border-slate-700">
          <button onClick={logout} className="w-full flex items-center gap-3 rounded-lg px-3 py-2 text-slate-700 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:text-slate-200 dark:hover:bg-rose-500/10">
            <LogOut className="w-5 h-5" />
            {!sidebarCollapsed && <span className="text-sm font-medium">Déconnexion</span>}
          </button>
        </div>
      </motion.aside>

      <div className={`dashboard-content-shell flex-1 min-w-0 overflow-auto transition-[margin] duration-200 ease-out ${sidebarCollapsed ? 'lg:ml-[80px]' : 'lg:ml-[280px]'}`}>
        <header className="sticky top-0 z-10 border-b border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-950">
          <div className="flex items-center gap-3 px-4 py-4 sm:px-6">
            <img src="/images/RundiCheck.png" alt="RundiCheck" className="logo-mark h-8 w-auto object-contain" />
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100 sm:text-2xl">{title}</h1>
              {subtitle && <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{subtitle}</p>}
            </div>
            {employee && <UserCircle className="ml-auto hidden h-5 w-5 text-indigo-500 sm:block" />}
          </div>
        </header>
        {employee && (
          <div className="relative z-10 border-b border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-700 dark:bg-slate-950 lg:hidden">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((value) => !value)}
              className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-left text-sm font-semibold text-slate-800 shadow-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              aria-label="Ouvrir le menu de l'espace employé"
              aria-expanded={mobileMenuOpen}
            >
              <span className="flex min-w-0 items-center gap-2">
                <Menu className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-300" />
                <span className="truncate">{activeItem.label}</span>
              </span>
              <ChevronDown className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${mobileMenuOpen ? 'rotate-180' : ''}`} />
            </button>

            <AnimatePresence>
              {mobileMenuOpen && (
                <motion.nav
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16, ease: 'easeOut' }}
                  className="absolute left-4 right-4 top-[calc(100%-0.5rem)] z-20 overflow-hidden rounded-lg border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900"
                >
                  {navItems.map((item) => {
                    const active = isActive(item.path);
                    return (
                      <button
                        key={item.path}
                        type="button"
                        onClick={() => handleNavigate(item.path)}
                        className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-sm font-semibold transition-colors ${
                          active
                            ? 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300'
                            : 'text-slate-700 hover:bg-slate-50 hover:text-indigo-600 dark:text-slate-200 dark:hover:bg-slate-800'
                        }`}
                      >
                        {item.icon}
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </motion.nav>
              )}
            </AnimatePresence>
          </div>
        )}
        <main className="p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
};

export default DashboardShell;
