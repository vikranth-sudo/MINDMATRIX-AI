import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Sparkles,
  FolderOpen,
  Search,
  FileBarChart2,
  Activity,
  Settings,
  ShieldCheck,
  HelpCircle,
  Sun,
  Moon,
  Bell,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { Logo } from '../components/Logo';
import { useAuthStore } from '../store/useAuthStore';
import { useThemeStore } from '../store/useThemeStore';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/workspace', label: 'AI Workspace', icon: Sparkles },
  { to: '/library', label: 'My Library', icon: FolderOpen },
  { to: '/search', label: 'Multimodal Search', icon: Search },
  { to: '/reports', label: 'AI Reports', icon: FileBarChart2 },
  { to: '/activity', label: 'Recent Activity', icon: Activity },
  { to: '/security', label: 'Security Audit', icon: ShieldCheck },
  { to: '/settings', label: 'Settings', icon: Settings },
  { to: '/help', label: 'Help & Support', icon: HelpCircle },
];

export const DashboardLayout: React.FC = () => {
  const { user, logout } = useAuthStore();
  const { theme, toggleTheme } = useThemeStore();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState('');
  const [showNotifs, setShowNotifs] = useState(false);

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickSearch.trim()) return;
    navigate(`/search?q=${encodeURIComponent(quickSearch.trim())}`);
    setQuickSearch('');
  };

  const SidebarContent = () => (
    <div className="flex h-full flex-col justify-between p-4">
      <div>
        <div className="px-2 py-2 mb-6 flex items-center justify-between">
          <Logo />
          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-800"
            aria-label="Close menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="space-y-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-3">
        <div className="rounded-xl bg-gradient-to-br from-indigo-500/10 via-violet-500/10 to-cyan-500/10 border border-indigo-500/20 p-3">
          <p className="text-xs font-semibold text-indigo-400">Connected Intelligence</p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            Cross-modal RAG across PDF, Image, Audio & Video.
          </p>
        </div>
        <button
          onClick={() => {
            logout();
            navigate('/login');
          }}
          className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2 text-sm font-medium text-rose-500 hover:bg-rose-500/10 transition"
        >
          <LogOut className="h-4 w-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
        <div className="sticky top-0 h-screen">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-xs" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-64 bg-[var(--bg-secondary)] border-r border-[var(--border-subtle)]">
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Top Navigation */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)]/85 backdrop-blur-md px-4 lg:px-8">
          <div className="flex items-center gap-3 flex-1 max-w-xl">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg p-2 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>

            <form onSubmit={handleGlobalSearch} className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Search across documents, images, audio & video..."
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] py-2 pl-9 pr-4 text-sm outline-none focus:border-indigo-500 transition"
              />
            </form>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={toggleTheme}
              className="rounded-xl border border-[var(--border-subtle)] p-2 text-slate-500 dark:text-slate-400 hover:text-indigo-500 transition"
              aria-label="Toggle theme"
              title="Switch theme"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <div className="relative">
              <button
                onClick={() => setShowNotifs(!showNotifs)}
                className="relative rounded-xl border border-[var(--border-subtle)] p-2 text-slate-500 dark:text-slate-400 hover:text-indigo-500 transition"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-indigo-500" />
              </button>
              {showNotifs && (
                <div className="absolute right-0 mt-2 w-72 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4 shadow-xl z-40">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">System Status</p>
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-300">
                    Multimodal processing pipelines are active. View Recent Activity for detailed job logs.
                  </p>
                </div>
              )}
            </div>

            <button
              onClick={() => navigate('/settings')}
              className="flex items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] py-1.5 pl-2 pr-3 hover:border-indigo-500/50 transition"
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-xs font-bold text-white">
                {(user?.profile?.full_name || user?.email || 'M')[0].toUpperCase()}
              </div>
              <div className="hidden sm:block text-left leading-tight">
                <p className="text-xs font-semibold truncate max-w-[120px]">
                  {user?.profile?.full_name || 'Member'}
                </p>
                <p className="text-[10px] text-slate-400 truncate max-w-[120px]">{user?.email}</p>
              </div>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
