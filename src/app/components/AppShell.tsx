'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { supabase } from '@/app/lib/supabase';
import { useTheme } from '@/app/components/ThemeProvider';
import { exportFullBackupExcel } from '@/app/lib/exportBackupExcel';
import { showToast } from '@/app/lib/toast';
import ImportExcelModal from '@/app/components/ImportExcelModal';
import AddUserModal from '@/app/components/AddUserModal';
import ChatDrawer from '@/app/components/ChatDrawer';
import type { SparePart, UserSession } from '@/types/gudang';
import {
  Package,
  Settings2,
  BookOpen,
  History,
  Inbox,
  ShieldCheck,
  Sun,
  Moon,
  LogOut,
  LogIn,
  Menu,
  X,
  MessageSquare,
  FileSpreadsheet,
  UserPlus,
  Download,
  Loader2,
} from 'lucide-react';

interface AppShellProps {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  headerActions?: React.ReactNode;
  currentUser?: UserSession | null;
  pendingCount?: number;
  spareParts?: SparePart[];
  onImportSuccess?: () => void;
  onSelectChatPart?: (part: SparePart) => void;
}

export default function AppShell({
  title,
  subtitle,
  children,
  headerActions,
  currentUser: externalUser,
  pendingCount: externalPendingCount,
  spareParts,
  onImportSuccess,
  onSelectChatPart,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();

  const [internalUser, setInternalUser] = useState<UserSession | null>(null);
  const [internalPendingCount, setInternalPendingCount] = useState<number>(0);
  const [isMoreOpen, setIsMoreOpen] = useState(false);

  // Global modals & drawers available from every page
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isManageUsersOpen, setIsManageUsersOpen] = useState(false);
  const [exportingBackup, setExportingBackup] = useState(false);

  const fetchSession = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      setInternalUser(null);
      setInternalPendingCount(0);
      return;
    }

    const { data: profile } = await supabase
      .from('users')
      .select('full_name, username, role')
      .eq('id', session.user.id)
      .maybeSingle();

    const role = profile?.role || 'TEKNISI';
    setInternalUser({
      id: session.user.id,
      email: session.user.email,
      name: profile?.full_name || profile?.username || session.user.email,
      role,
    });

    if (externalPendingCount === undefined && role === 'ADMIN') {
      const { count } = await supabase
        .from('stock_requests')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'PENDING');
      setInternalPendingCount(count || 0);
    }
  }, [externalPendingCount]);

  useEffect(() => {
    if (externalUser === undefined) {
      fetchSession();
    }
  }, [externalUser, fetchSession]);

  const user = externalUser !== undefined ? externalUser : internalUser;
  const pendingCount = externalPendingCount !== undefined ? externalPendingCount : internalPendingCount;
  const isAdmin = user?.role === 'ADMIN';
  const isLoggedIn = !!user;

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setInternalUser(null);
    setIsMoreOpen(false);
    router.push('/login');
  };

  const handleExportBackup = async () => {
    if (exportingBackup) return;
    setIsMoreOpen(false);
    setExportingBackup(true);
    try {
      const summary = await exportFullBackupExcel();
      showToast(
        `Backup Excel berhasil diunduh (${summary.fileName}): ${summary.partsCount} part, ${summary.logsCount} log, ${summary.requestsCount} pengajuan.`,
        'success'
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal mengekspor backup data.';
      showToast(`Export gagal: ${msg}`, 'error');
    } finally {
      setExportingBackup(false);
    }
  };

  const handleChatSelectPart = (part: SparePart) => {
    setIsChatOpen(false);
    if (onSelectChatPart) {
      onSelectChatPart(part);
    } else {
      router.push('/');
    }
  };

  const primaryNav = [
    { href: '/', label: 'Katalog Part', icon: Package },
    { href: '/machine-history', label: 'Pergantian Mesin', icon: Settings2 },
    { href: '/machine-manuals', label: 'Manual Book', icon: BookOpen },
    { href: '/stock-logs', label: 'Audit Log', icon: History },
  ];

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/';
    return pathname.startsWith(href);
  };

  const userInitials = (user?.name || 'GP')
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-screen overflow-x-clip bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      {/* DESKTOP & TABLET SIDEBAR */}
      <aside className="hidden md:flex md:w-60 lg:w-64 md:flex-col md:fixed md:inset-y-0 bg-white dark:bg-slate-900 border-r border-slate-200/80 dark:border-slate-800 z-30">
        {/* Brand */}
        <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-200/80 dark:border-slate-800 shrink-0">
          <Link href="/" className="flex items-center gap-3 group">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-sm shadow-blue-600/20 group-hover:bg-blue-700 transition">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-slate-900 dark:text-white tracking-tight block leading-none text-base">
                GudangPart
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium block mt-1">
                Inventory & Maintenance
              </span>
            </div>
          </Link>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
          <div>
            <p className="px-3 mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Menu Utama
            </p>
            <div className="space-y-1">
              {primaryNav.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                      active
                        ? 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400 font-semibold'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400 dark:text-slate-500'
                      }`}
                    />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>

          {isLoggedIn && (
            <div>
              <p className="px-3 mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Pengajuan & Akses
              </p>
              <div className="space-y-1">
                <Link
                  href="/my-requests"
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                    isActive('/my-requests')
                      ? 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400 font-semibold'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Inbox
                    className={`w-4 h-4 shrink-0 ${
                      isActive('/my-requests')
                        ? 'text-blue-600 dark:text-blue-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  />
                  <span>Pengajuan Saya</span>
                </Link>

                {isAdmin && (
                  <Link
                    href="/admin/requests"
                    className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                      isActive('/admin/requests')
                        ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 font-semibold'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <ShieldCheck
                        className={`w-4 h-4 shrink-0 ${
                          isActive('/admin/requests')
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-amber-500'
                        }`}
                      />
                      <span>Persetujuan Stok</span>
                    </span>
                    {pendingCount > 0 && (
                      <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-amber-500 text-white">
                        {pendingCount}
                      </span>
                    )}
                  </Link>
                )}
              </div>
            </div>
          )}

          {isAdmin && (
            <div>
              <p className="px-3 mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Alat Admin
              </p>
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => setIsImportModalOpen(true)}
                  className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white transition"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Impor Excel</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportBackup}
                  disabled={exportingBackup}
                  className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white transition disabled:opacity-50"
                >
                  {exportingBackup ? (
                    <Loader2 className="w-4 h-4 text-amber-500 animate-spin shrink-0" />
                  ) : (
                    <Download className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  )}
                  <span>{exportingBackup ? 'Mengunduh Backup...' : 'Unduh Backup Excel'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsManageUsersOpen(true)}
                  className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white transition"
                >
                  <UserPlus className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span>Kelola Pengguna</span>
                </button>
              </div>
            </div>
          )}
        </nav>

        {/* Bottom Controls: Theme & User */}
        <div className="p-3 border-t border-slate-200/80 dark:border-slate-800 space-y-2.5 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100/80 dark:bg-slate-800/80 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition"
          >
            <span className="flex items-center gap-2">
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-slate-500" />
              )}
              {theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
            </span>
            <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-white dark:bg-slate-700 text-slate-500 dark:text-slate-300 border border-slate-200/80 dark:border-slate-600">
              {theme === 'dark' ? 'Gelap' : 'Terang'}
            </span>
          </button>

          {user ? (
            <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-blue-600/10 dark:bg-blue-500/20 text-blue-700 dark:text-blue-400 font-bold text-xs flex items-center justify-center shrink-0">
                  {userInitials}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                    {user.name}
                  </p>
                  <p className="text-[10px] font-bold tracking-wide text-slate-400 dark:text-slate-400 uppercase">
                    {user.role || 'TEKNISI'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                title="Keluar"
                className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-lg transition shrink-0"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition shadow-sm"
            >
              <LogIn className="w-4 h-4" /> Masuk
            </Link>
          )}
        </div>
      </aside>

      {/* MAIN COLUMN */}
      <div className="md:pl-60 lg:pl-64 flex flex-col min-h-screen min-w-0">
        {/* TOP BAR */}
        <header className="sticky top-0 z-30 h-16 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800">
          <div className="h-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Link
                href="/"
                className="md:hidden w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-sm"
              >
                <Package className="w-4 h-4" />
              </Link>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white truncate">
                  {title}
                </h1>
                {subtitle && (
                  <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                    {subtitle}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {isLoggedIn && (
                <button
                  type="button"
                  onClick={() => setIsChatOpen(true)}
                  className="inline-flex items-center gap-1.5 p-2 md:px-3 md:py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 md:bg-slate-100 md:dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 md:hover:bg-slate-200/80 md:dark:hover:bg-slate-700 transition"
                  title="Diskusi Tim"
                >
                  <MessageSquare className="w-5 h-5 md:w-4 md:h-4 text-blue-600 dark:text-blue-400" />
                  <span className="hidden md:inline">Diskusi</span>
                </button>
              )}

              {headerActions}

              <button
                type="button"
                onClick={toggleTheme}
                className="md:hidden p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                title={theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
              >
                {theme === 'dark' ? (
                  <Sun className="w-5 h-5 text-amber-400" />
                ) : (
                  <Moon className="w-5 h-5 text-slate-600" />
                )}
              </button>
            </div>
          </div>
        </header>

        {/* PAGE CONTENT */}
        <main className="flex-1 max-w-7xl w-full min-w-0 mx-auto px-4 sm:px-6 lg:px-8 py-5 pb-24 md:pb-8">
          {children}
        </main>
      </div>

      {/* MOBILE BOTTOM NAVIGATION — SELALU FIXED & SERAGAM 5 TAB DI LAYAR HP (< 768px) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 w-full max-w-[100vw] overflow-hidden z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-5 h-16 w-full max-w-lg mx-auto px-1">
          <Link
            href="/"
            className={`min-w-0 px-0.5 flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition ${
              isActive('/')
                ? 'text-blue-600 dark:text-blue-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Package className="w-5 h-5 shrink-0" />
            <span className="truncate max-w-full">Katalog</span>
          </Link>

          <Link
            href="/machine-history"
            className={`min-w-0 px-0.5 flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition ${
              isActive('/machine-history')
                ? 'text-blue-600 dark:text-blue-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Settings2 className="w-5 h-5 shrink-0" />
            <span className="truncate max-w-full">Mesin</span>
          </Link>

          <Link
            href="/machine-manuals"
            className={`min-w-0 px-0.5 flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition ${
              isActive('/machine-manuals')
                ? 'text-blue-600 dark:text-blue-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <BookOpen className="w-5 h-5 shrink-0" />
            <span className="truncate max-w-full">Manual</span>
          </Link>

          {isAdmin ? (
            <Link
              href="/admin/requests"
              className={`min-w-0 px-0.5 relative flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition ${
                isActive('/admin/requests')
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <div className="relative">
                <ShieldCheck className="w-5 h-5 shrink-0" />
                {pendingCount > 0 && (
                  <span className="absolute -top-1 -right-2 min-w-4 h-4 px-1 rounded-full bg-amber-500 text-white text-[9px] font-bold flex items-center justify-center">
                    {pendingCount}
                  </span>
                )}
              </div>
              <span className="truncate max-w-full">Persetujuan</span>
            </Link>
          ) : isLoggedIn ? (
            <Link
              href="/my-requests"
              className={`min-w-0 px-0.5 flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition ${
                isActive('/my-requests')
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Inbox className="w-5 h-5 shrink-0" />
              <span className="truncate max-w-full">Pengajuan</span>
            </Link>
          ) : (
            <Link
              href="/stock-logs"
              className={`min-w-0 px-0.5 flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition ${
                isActive('/stock-logs')
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <History className="w-5 h-5 shrink-0" />
              <span className="truncate max-w-full">Audit</span>
            </Link>
          )}

          <button
            type="button"
            onClick={() => setIsMoreOpen(true)}
            className="min-w-0 px-0.5 flex flex-col items-center justify-center gap-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition"
          >
            <Menu className="w-5 h-5 shrink-0" />
            <span className="truncate max-w-full">Menu</span>
          </button>
        </div>
      </nav>

      {/* MOBILE MORE SHEET — KONSISTEN DI SEMUA HALAMAN */}
      {isMoreOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end"
          onClick={() => setIsMoreOpen(false)}
        >
          <div
            className="w-full bg-white dark:bg-slate-900 rounded-t-3xl border-t border-slate-200 dark:border-slate-800 p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-4 max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  {user ? user.name : 'Menu GudangPart'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {user ? `Role: ${user.role || 'TEKNISI'}` : 'Belum masuk'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsMoreOpen(false)}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isAdmin && (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsMoreOpen(false);
                      setIsImportModalOpen(true);
                    }}
                    className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                  >
                    <FileSpreadsheet className="w-4 h-4" /> Impor Excel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsMoreOpen(false);
                      setIsManageUsersOpen(true);
                    }}
                    className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400"
                  >
                    <UserPlus className="w-4 h-4" /> Kelola Pengguna
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleExportBackup}
                  disabled={exportingBackup}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 disabled:opacity-50"
                >
                  {exportingBackup ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  <span>{exportingBackup ? 'Mengunduh Backup...' : 'Unduh Backup Excel'}</span>
                </button>
              </div>
            )}

            <div className="space-y-1">
              <Link
                href="/stock-logs"
                onClick={() => setIsMoreOpen(false)}
                className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <History className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Audit Log Stok</span>
              </Link>

              {isLoggedIn && (
                <Link
                  href="/my-requests"
                  onClick={() => setIsMoreOpen(false)}
                  className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Inbox className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>Pengajuan Saya</span>
                </Link>
              )}

              <button
                type="button"
                onClick={toggleTheme}
                className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <span className="flex items-center gap-3">
                  {theme === 'dark' ? (
                    <Sun className="w-4 h-4 text-amber-400" />
                  ) : (
                    <Moon className="w-4 h-4 text-slate-500" />
                  )}
                  <span>{theme === 'dark' ? 'Ganti ke Mode Terang' : 'Ganti ke Mode Gelap'}</span>
                </span>
              </button>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              {user ? (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 text-sm font-semibold"
                >
                  <LogOut className="w-4 h-4" /> Keluar dari Akun
                </button>
              ) : (
                <Link
                  href="/login"
                  onClick={() => setIsMoreOpen(false)}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold"
                >
                  <LogIn className="w-4 h-4" /> Masuk
                </Link>
              )}
            </div>
          </div>
        </div>
      )}

      {/* GLOBAL MODALS & DRAWERS */}
      {isLoggedIn && (
        <ChatDrawer
          isOpen={isChatOpen}
          onClose={() => setIsChatOpen(false)}
          currentUser={user}
          spareParts={spareParts}
          onSelectPart={handleChatSelectPart}
        />
      )}

      {isAdmin && (
        <>
          <ImportExcelModal
            isOpen={isImportModalOpen}
            onClose={() => setIsImportModalOpen(false)}
            onSuccess={() => {
              if (onImportSuccess) onImportSuccess();
            }}
          />
          <AddUserModal
            isOpen={isManageUsersOpen}
            onClose={() => setIsManageUsersOpen(false)}
          />
        </>
      )}
    </div>
  );
}
