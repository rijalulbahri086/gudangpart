'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { supabase } from '@/app/lib/supabase';
import Link from 'next/link';
import {
  Package,
  Search,
  Plus,
  FileSpreadsheet,
  UserPlus,
  MessageSquare,
  X,
  Loader2,
  AlertTriangle,
  Cpu,
  MapPin,
  LayoutGrid,
  List,
  RefreshCw,
  PackagePlus,
  Trash2,
  Pencil,
  ChevronDown,
  Clock,
  Layers,
  Ban,
  Download,
} from 'lucide-react';

import AppShell from '@/app/components/AppShell';
import PartDetailModal from '@/app/components/PartDetailModal';
import RequestModal from '@/app/components/RequestModal';
import EditPartModal from '@/app/components/EditPartModal';
import ImportExcelModal from '@/app/components/ImportExcelModal';
import AddUserModal from '@/app/components/AddUserModal';
import AddPartModal from '@/app/components/AddPartModal';
import ChatDrawer from '@/app/components/ChatDrawer';
import { exportFullBackupExcel } from '@/app/lib/exportBackupExcel';
import { DASHBOARD_MACHINE_FILTER_LIST } from '@/constants/machines';
import type { SparePart, UserSession } from '@/types/gudang';

type StockFilter = 'ALL' | 'LOW' | 'OUT';

export default function DashboardPage() {
  // Data State
  const [items, setItems] = useState<SparePart[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  const [pendingCount, setPendingCount] = useState<number>(0);

  // Tampilan State: 'GRID' (Kartu) vs 'LIST' (Tabel Ringkas)
  const [viewMode, setViewMode] = useState<'GRID' | 'LIST'>('GRID');

  // Filter & Search State
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedMachine, setSelectedMachine] = useState<string>('ALL');
  const [selectedCondition, setSelectedCondition] = useState<string>('ALL');
  const [stockFilter, setStockFilter] = useState<StockFilter>('ALL');

  // Modal & Drawer UI States
  const [isAdminMenuOpen, setIsAdminMenuOpen] = useState<boolean>(false);
  const [isChatOpen, setIsChatOpen] = useState<boolean>(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState<boolean>(false);
  const [isAddUserModalOpen, setIsAddUserModalOpen] = useState<boolean>(false);
  const [isAddPartModalOpen, setIsAddPartModalOpen] = useState<boolean>(false);
  const [exportingBackup, setExportingBackup] = useState<boolean>(false);

  // Detail & Action Modal States
  const [selectedDetailItem, setSelectedDetailItem] = useState<SparePart | null>(null);
  const [selectedEditItem, setSelectedEditItem] = useState<SparePart | null>(null);
  const [requestItem, setRequestItem] = useState<{ item: SparePart; type: 'MASUK' | 'KELUAR' } | null>(null);

  const adminMenuRef = useRef<HTMLDivElement | null>(null);

  // Tutup dropdown admin saat klik di luar
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (adminMenuRef.current && !adminMenuRef.current.contains(e.target as Node)) {
        setIsAdminMenuOpen(false);
      }
    };
    if (isAdminMenuOpen) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isAdminMenuOpen]);

  // Sinkronisasi modal detail dengan tombol Back HP
  useEffect(() => {
    const handlePopState = () => {
      if (selectedDetailItem) {
        setSelectedDetailItem(null);
      }
    };

    if (selectedDetailItem) {
      window.history.pushState({ modalOpen: true }, '');
      window.addEventListener('popstate', handlePopState);
    }

    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [selectedDetailItem]);

  const handleCloseDetail = () => {
    if (selectedDetailItem) {
      window.history.back();
    }
    setSelectedDetailItem(null);
  };

  // 1. Ambil Sesi Pengguna & Pending Requests
  const checkSession = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (session) {
      const { data: profile } = await supabase
        .from('users')
        .select('full_name, username, role')
        .eq('id', session.user.id)
        .maybeSingle();

      const role = profile?.role || 'TEKNISI';
      setCurrentUser({
        id: session.user.id,
        email: session.user.email,
        name: profile?.full_name || profile?.username || session.user.email,
        role,
      });

      // Hitung jumlah pending request untuk badge & KPI
      const query = supabase
        .from('stock_requests')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'PENDING');

      const { count } =
        role === 'ADMIN'
          ? await query
          : await query.eq('requester_id', session.user.id);

      setPendingCount(count || 0);
    } else {
      setCurrentUser(null);
      setPendingCount(0);
    }
  }, []);

  // 2. Ambil Data Katalog Spare Part
  const fetchSpareParts = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('spare_parts')
        .select('*')
        .order('name', { ascending: true });

      if (error) throw error;
      setItems((data as SparePart[]) || []);
    } catch (err: unknown) {
      console.error('Error fetching spare parts:', err instanceof Error ? err.message : err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkSession();
    fetchSpareParts();
  }, [checkSession, fetchSpareParts]);

  // 3. Fungsi Hapus Barang (Khusus Admin)
  const handleDeletePart = async (id: string, imageUrl: string | null, name: string) => {
    if (currentUser?.role !== 'ADMIN') {
      alert('Akses ditolak! Hanya Admin yang dapat menghapus barang.');
      return;
    }

    const confirmDelete = window.confirm(
      `Apakah Anda yakin ingin menghapus "${name}" dari master data? Tindakan ini tidak dapat dibatalkan.`
    );
    if (!confirmDelete) return;

    try {
      if (imageUrl) {
        try {
          const urlObj = new URL(imageUrl);
          const pathParts = urlObj.pathname.split('/sparepart-images/');
          if (pathParts.length > 1) {
            const filePath = pathParts[1];
            await supabase.storage.from('sparepart-images').remove([filePath]);
          }
        } catch (imgErr) {
          console.warn('Gagal menghapus file gambar fisik, melanjutkan penghapusan data database:', imgErr);
        }
      }

      const { error } = await supabase.from('spare_parts').delete().eq('id', id);
      if (error) throw error;

      alert('Barang berhasil dihapus dari sistem.');
      fetchSpareParts();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Terjadi kesalahan.';
      alert(`Gagal menghapus barang: ${msg}`);
    }
  };

  // KPI Metrics
  const stats = useMemo(() => {
    let lowCount = 0;
    let outCount = 0;
    let totalUnits = 0;

    for (const item of items) {
      const stock = Number(item.stock) || 0;
      const minStock = Number(item.min_stock) || 0;
      totalUnits += stock;
      if (stock <= 0) {
        outCount += 1;
      } else if (stock <= minStock) {
        lowCount += 1;
      }
    }

    return {
      totalItems: items.length,
      lowCount,
      outCount,
      totalUnits,
    };
  }, [items]);

  // Filter Data
  const filteredItems = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return items.filter((item) => {
      const matchSearch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.part_number?.toLowerCase().includes(q) ||
        item.sku?.toLowerCase().includes(q) ||
        item.rack_location?.toLowerCase().includes(q) ||
        item.aliases?.some((alias) => alias.toLowerCase().includes(q)) ||
        false;

      const matchMachine = selectedMachine === 'ALL' || item.machine_target === selectedMachine;
      const matchCondition = selectedCondition === 'ALL' || item.condition === selectedCondition;

      const stock = Number(item.stock) || 0;
      const minStock = Number(item.min_stock) || 0;
      const matchStock =
        stockFilter === 'ALL' ||
        (stockFilter === 'OUT' && stock <= 0) ||
        (stockFilter === 'LOW' && stock > 0 && stock <= minStock);

      return matchSearch && matchMachine && matchCondition && matchStock;
    });
  }, [items, searchQuery, selectedMachine, selectedCondition, stockFilter]);

  const isAdmin = currentUser?.role === 'ADMIN';
  const isLoggedIn = !!currentUser;

  const hasActiveFilters =
    !!searchQuery ||
    selectedMachine !== 'ALL' ||
    selectedCondition !== 'ALL' ||
    stockFilter !== 'ALL';

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedMachine('ALL');
    setSelectedCondition('ALL');
    setStockFilter('ALL');
  };

  const handleExportBackup = async () => {
    if (exportingBackup) return;
    setIsAdminMenuOpen(false);
    setExportingBackup(true);
    try {
      const summary = await exportFullBackupExcel();
      alert(
        `Backup Excel berhasil diunduh!\n\nFile: ${summary.fileName}\n• Katalog Part: ${summary.partsCount} item\n• Audit Log Stok: ${summary.logsCount} baris\n• Pergantian Mesin: ${summary.machineHistoryCount} baris\n• Semua Request: ${summary.requestsCount} baris\n• Diskusi Tim: ${summary.chatsCount} pesan`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal mengekspor backup data.';
      alert(`Export gagal: ${msg}`);
    } finally {
      setExportingBackup(false);
    }
  };

  const headerActions = (
    <div className="flex items-center gap-2">
      {isLoggedIn && (
        <button
          type="button"
          onClick={() => setIsChatOpen(true)}
          className="hidden lg:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 transition"
        >
          <MessageSquare className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <span>Diskusi</span>
        </button>
      )}

      {isAdmin && (
        <>
          <button
            type="button"
            onClick={() => setIsAddPartModalOpen(true)}
            className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white px-3 sm:px-3.5 py-2 rounded-xl text-xs font-semibold transition shadow-sm shadow-blue-600/20"
          >
            <PackagePlus className="w-4 h-4" />
            <span className="hidden sm:inline">Tambah Barang</span>
          </button>

          <div className="relative hidden lg:block" ref={adminMenuRef}>
            <button
              type="button"
              onClick={() => setIsAdminMenuOpen((prev) => !prev)}
              disabled={exportingBackup}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 transition disabled:opacity-60"
            >
              {exportingBackup ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600 dark:text-blue-400" />
                  <span>Mengekspor...</span>
                </>
              ) : (
                <>
                  <span>Kelola</span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </>
              )}
            </button>

            {isAdminMenuOpen && (
              <div className="absolute right-0 mt-2 w-52 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl py-1.5 z-50">
                <button
                  type="button"
                  onClick={() => {
                    setIsAdminMenuOpen(false);
                    setIsImportModalOpen(true);
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Import Excel</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportBackup}
                  disabled={exportingBackup}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition disabled:opacity-50"
                >
                  <Download className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>Export Backup Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsAdminMenuOpen(false);
                    setIsAddUserModalOpen(true);
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
                >
                  <UserPlus className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>Kelola Pengguna</span>
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );

  const mobileExtraActions = isAdmin ? (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setIsImportModalOpen(true)}
          className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
        >
          <FileSpreadsheet className="w-4 h-4" /> Import Excel
        </button>
        <button
          type="button"
          onClick={() => setIsAddUserModalOpen(true)}
          className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400"
        >
          <UserPlus className="w-4 h-4" /> Kelola User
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
        <span>{exportingBackup ? 'Mengekspor Backup...' : 'Export Backup Excel (Semua Data)'}</span>
      </button>
    </div>
  ) : undefined;

  return (
    <AppShell
      title="Katalog Spare Part"
      subtitle="Pantau ketersediaan stok, lokasi rak, dan pengambilan part mesin"
      currentUser={currentUser}
      pendingCount={pendingCount}
      headerActions={headerActions}
      mobileExtraActions={mobileExtraActions}
      onOpenChat={() => setIsChatOpen(true)}
    >
      <div className="space-y-5">
        {/* KPI SUMMARY STRIP */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => setStockFilter('ALL')}
            className={`text-left p-4 rounded-2xl border transition ${
              stockFilter === 'ALL'
                ? 'bg-white dark:bg-slate-900 border-blue-500/60 dark:border-blue-500/50 shadow-sm'
                : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Total Katalog
              </span>
              <Layers className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            </div>
            <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-white">
              {stats.totalItems}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {stats.totalUnits.toLocaleString('id-ID')} total unit tersimpan
            </p>
          </button>

          <button
            type="button"
            onClick={() => setStockFilter((prev) => (prev === 'LOW' ? 'ALL' : 'LOW'))}
            className={`text-left p-4 rounded-2xl border transition ${
              stockFilter === 'LOW'
                ? 'bg-amber-50/70 dark:bg-amber-500/10 border-amber-500/70 shadow-sm'
                : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 hover:border-amber-300 dark:hover:border-amber-700/60'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Stok Menipis
              </span>
              <AlertTriangle className="w-4 h-4 text-amber-500" />
            </div>
            <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-amber-600 dark:text-amber-400">
              {stats.lowCount}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {stockFilter === 'LOW' ? 'Filter aktif (klik reset)' : 'Klik untuk filter cepat'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setStockFilter((prev) => (prev === 'OUT' ? 'ALL' : 'OUT'))}
            className={`text-left p-4 rounded-2xl border transition ${
              stockFilter === 'OUT'
                ? 'bg-rose-50/70 dark:bg-rose-500/10 border-rose-500/70 shadow-sm'
                : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 hover:border-rose-300 dark:hover:border-rose-700/60'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Stok Habis
              </span>
              <Ban className="w-4 h-4 text-rose-500" />
            </div>
            <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-rose-600 dark:text-rose-400">
              {stats.outCount}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {stockFilter === 'OUT' ? 'Filter aktif (klik reset)' : 'Perlu restock segera'}
            </p>
          </button>

          {isLoggedIn ? (
            <Link
              href={isAdmin ? '/admin/requests' : '/my-requests'}
              className="p-4 rounded-2xl border bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-600 transition block"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {isAdmin ? 'Menunggu Approval' : 'Request Pending'}
                </span>
                <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              </div>
              <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-white">
                {pendingCount}
              </p>
              <p className="text-[11px] text-blue-600 dark:text-blue-400 font-medium mt-0.5">
                {isAdmin ? 'Buka antrean approval →' : 'Lihat status pengajuan →'}
              </p>
            </Link>
          ) : (
            <Link
              href="/login"
              className="p-4 rounded-2xl border bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-600 transition block"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Akses Teknisi
                </span>
                <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              </div>
              <p className="mt-2 text-base font-bold text-slate-900 dark:text-white">
                Mode Baca
              </p>
              <p className="text-[11px] text-blue-600 dark:text-blue-400 font-medium mt-1">
                Login untuk ambil part →
              </p>
            </Link>
          )}
        </section>

        {/* FILTER & SEARCH BAR */}
        <section className="bg-white dark:bg-slate-900 p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
            <div className="relative md:col-span-6">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama barang, part number, SKU, alias, atau lokasi rak..."
                className="w-full pl-10 pr-9 py-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-blue-500 transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  title="Hapus pencarian"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="md:col-span-3">
              <select
                value={selectedMachine}
                onChange={(e) => setSelectedMachine(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 outline-none focus:ring-2 focus:ring-blue-500 transition truncate"
              >
                {DASHBOARD_MACHINE_FILTER_LIST.map((m) => (
                  <option key={m} value={m}>
                    {m === 'ALL' ? 'Semua Mesin Target' : m}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <select
                value={selectedCondition}
                onChange={(e) => setSelectedCondition(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 outline-none focus:ring-2 focus:ring-blue-500 transition"
              >
                <option value="ALL">Semua Kondisi</option>
                <option value="BARU">Kondisi: BARU</option>
                <option value="BEKAS">Kondisi: BEKAS</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Menampilkan <b className="text-slate-900 dark:text-white tabular-nums">{filteredItems.length}</b> dari {items.length} item
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Reset filter
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  fetchSpareParts();
                  checkSession();
                }}
                className="p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-xl transition"
                title="Refresh Data"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>

              <div className="bg-slate-100 dark:bg-slate-800 p-1 rounded-xl flex items-center border border-slate-200/80 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setViewMode('GRID')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    viewMode === 'GRID'
                      ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Kartu</span>
                </button>

                <button
                  type="button"
                  onClick={() => setViewMode('LIST')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    viewMode === 'LIST'
                      ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Tabel</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* KATALOG DISPLAY */}
        {loading ? (
          <div className="text-center py-20 text-slate-400 flex flex-col items-center justify-center gap-2">
            <Loader2 className="w-8 h-8 animate-spin text-blue-600 dark:text-blue-400" />
            <span className="text-xs">Memuat katalog spare part...</span>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="text-center py-16 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 shadow-xs">
            <Package className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
            <h3 className="font-bold text-slate-700 dark:text-slate-200 text-base">
              Tidak Ada Barang Ditemukan
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {hasActiveFilters
                ? 'Tidak ada spare part yang cocok dengan filter atau kata kunci saat ini.'
                : 'Belum ada barang tersimpan di katalog.'}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition"
              >
                Tampilkan Semua Barang
              </button>
            )}
          </div>
        ) : viewMode === 'GRID' ? (
          /* TAMPILAN 1: GRID KARTU — FRAME 4:3 OBJECT-CONTAIN (AMAN UNTUK FOTO VERTIKAL & HORIZONTAL) */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredItems.map((item) => {
              const stock = Number(item.stock) || 0;
              const minStock = Number(item.min_stock) || 0;
              const isOut = stock <= 0;
              const isLow = stock > 0 && stock <= minStock;

              return (
                <div
                  key={item.id}
                  onClick={() => setSelectedDetailItem(item)}
                  className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs hover:shadow-md hover:border-slate-300 dark:hover:border-slate-700 transition flex flex-col justify-between overflow-hidden group cursor-pointer"
                >
                  <div>
                    {/* Frame 4:3 dengan object-contain agar foto vertikal maupun horizontal tampil utuh */}
                    <div className="relative aspect-[4/3] w-full bg-slate-100/90 dark:bg-slate-800/70 flex items-center justify-center overflow-hidden border-b border-slate-100 dark:border-slate-800 p-2">
                      {item.image_url ? (
                        <img
                          src={item.image_url}
                          alt={item.name}
                          loading="lazy"
                          className="max-h-full max-w-full object-contain rounded-lg group-hover:scale-[1.03] transition duration-300"
                        />
                      ) : (
                        <Package className="w-12 h-12 text-slate-300 dark:text-slate-600" />
                      )}

                      <div className="absolute top-2.5 left-2.5 flex gap-1.5 flex-wrap">
                        <span className="bg-slate-900/80 dark:bg-slate-950/85 text-white text-[10px] font-bold px-2 py-0.5 rounded-md backdrop-blur-xs">
                          {item.condition}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                            item.grade === 'ORIGINAL'
                              ? 'bg-emerald-600 text-white'
                              : 'bg-sky-600 text-white'
                          }`}
                        >
                          {item.grade}
                        </span>
                      </div>
                    </div>

                    <div className="p-4 space-y-2">
                      <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm line-clamp-2 leading-snug">
                        {item.name}
                      </h3>

                      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-400 dark:text-slate-500 font-mono">
                        {item.part_number && (
                          <span>
                            PN: <b className="text-slate-700 dark:text-slate-300">{item.part_number}</b>
                          </span>
                        )}
                        {item.sku && (
                          <span>
                            SKU: <b className="text-slate-700 dark:text-slate-300">{item.sku}</b>
                          </span>
                        )}
                      </div>

                      <div className="space-y-1 text-xs text-slate-500 dark:text-slate-400 pt-1">
                        <div className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                          <span className="truncate">
                            Rak: <b className="text-slate-700 dark:text-slate-200">{item.rack_location || '-'}</b>
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Cpu className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                          <span className="truncate">{item.machine_target || 'Umum'}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Aksi kartu */}
                  <div className="p-4 pt-0 space-y-2.5" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-3">
                      <div>
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-semibold block">
                          Sisa Stok
                        </span>
                        <span
                          className={`text-base font-bold tabular-nums ${
                            isOut
                              ? 'text-rose-600 dark:text-rose-400'
                              : isLow
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {item.stock}{' '}
                          <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                            {item.unit}
                          </span>
                        </span>
                      </div>

                      {isOut ? (
                        <span className="flex items-center gap-1 text-[10px] bg-rose-100 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400 px-2 py-0.5 rounded-full font-bold">
                          <Ban className="w-3 h-3" /> Habis
                        </span>
                      ) : isLow ? (
                        <span className="flex items-center gap-1 text-[10px] bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 px-2 py-0.5 rounded-full font-bold">
                          <AlertTriangle className="w-3 h-3" /> Menipis
                        </span>
                      ) : null}
                    </div>

                    {isLoggedIn && (
                      <button
                        type="button"
                        onClick={() => setRequestItem({ item, type: 'KELUAR' })}
                        className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold transition shadow-xs flex items-center justify-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" /> Ambil Part
                      </button>
                    )}

                    {isAdmin && (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedEditItem(item)}
                          className="flex-1 py-1.5 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl text-[11px] font-semibold transition flex items-center justify-center gap-1"
                        >
                          <Pencil className="w-3 h-3" /> Edit Master
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePart(item.id, item.image_url, item.name)}
                          className="px-3 py-1.5 bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 text-rose-600 dark:text-rose-400 rounded-xl text-[11px] font-semibold transition flex items-center justify-center"
                          title="Hapus Barang"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* TAMPILAN 2: LIST TABEL RINGKAS */
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 font-bold uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-3.5 px-4">Nama Spare Part</th>
                    <th className="py-3.5 px-4">Part Number / SKU</th>
                    <th className="py-3.5 px-4">Rak & Mesin</th>
                    <th className="py-3.5 px-4">Stok</th>
                    <th className="py-3.5 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-200">
                  {filteredItems.map((item) => {
                    const stock = Number(item.stock) || 0;
                    const minStock = Number(item.min_stock) || 0;
                    const isOut = stock <= 0;
                    const isLow = stock > 0 && stock <= minStock;

                    return (
                      <tr
                        key={item.id}
                        onClick={() => setSelectedDetailItem(item)}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition cursor-pointer"
                      >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 overflow-hidden shrink-0 border border-slate-200/70 dark:border-slate-700 flex items-center justify-center p-0.5">
                              {item.image_url ? (
                                <img
                                  src={item.image_url}
                                  alt={item.name}
                                  loading="lazy"
                                  className="max-w-full max-h-full object-contain"
                                />
                              ) : (
                                <Package className="w-4 h-4 text-slate-400" />
                              )}
                            </div>
                            <div>
                              <span className="font-bold text-slate-900 dark:text-slate-100 block text-xs">
                                {item.name}
                              </span>
                              <div className="flex gap-1 mt-0.5">
                                <span className="text-[9px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold px-1.5 py-0.5 rounded">
                                  {item.condition}
                                </span>
                                <span className="text-[9px] bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400 font-bold px-1.5 py-0.5 rounded">
                                  {item.grade}
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-4 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          <div>PN: {item.part_number || '-'}</div>
                          {item.sku && <div className="text-[10px] text-slate-400 dark:text-slate-500">SKU: {item.sku}</div>}
                        </td>

                        <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                          <div className="font-semibold text-slate-800 dark:text-slate-100">
                            Rak: {item.rack_location || '-'}
                          </div>
                          <div className="text-[10px] text-slate-400 dark:text-slate-500">
                            {item.machine_target || 'Umum'}
                          </div>
                        </td>

                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`font-bold tabular-nums ${
                              isOut
                                ? 'text-rose-600 dark:text-rose-400'
                                : isLow
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            {item.stock} {item.unit}
                          </span>
                          {isOut ? (
                            <span className="ml-1.5 text-[9px] bg-rose-100 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400 px-1.5 py-0.5 rounded-md font-bold inline-block">
                              Habis
                            </span>
                          ) : isLow ? (
                            <span className="ml-1.5 text-[9px] bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 px-1.5 py-0.5 rounded-md font-bold inline-block">
                              Menipis
                            </span>
                          ) : null}
                        </td>

                        <td className="py-3 px-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1.5">
                            {isLoggedIn && (
                              <button
                                type="button"
                                onClick={() => setRequestItem({ item, type: 'KELUAR' })}
                                className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold transition inline-flex items-center gap-1"
                              >
                                <Plus className="w-3.5 h-3.5" /> Ambil
                              </button>
                            )}

                            {isAdmin && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setSelectedEditItem(item)}
                                  className="p-1.5 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-lg transition"
                                  title="Edit Master"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeletePart(item.id, item.image_url, item.name)}
                                  className="p-1.5 bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 text-rose-600 dark:text-rose-400 rounded-lg transition"
                                  title="Hapus Barang"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* MODAL INTEGRASI */}
      <PartDetailModal
        isOpen={!!selectedDetailItem}
        item={selectedDetailItem}
        onClose={handleCloseDetail}
        canRequest={isLoggedIn}
        onOpenRequest={(item, type) => setRequestItem({ item, type })}
      />

      {isLoggedIn && (
        <RequestModal
          isOpen={!!requestItem}
          item={requestItem?.item || null}
          type={requestItem?.type || 'KELUAR'}
          onClose={() => setRequestItem(null)}
          onSuccess={() => {
            fetchSpareParts();
            checkSession();
          }}
        />
      )}

      {isAdmin && (
        <>
          <AddPartModal
            isOpen={isAddPartModalOpen}
            onClose={() => setIsAddPartModalOpen(false)}
            onSuccess={fetchSpareParts}
          />

          <EditPartModal
            isOpen={!!selectedEditItem}
            item={selectedEditItem}
            onClose={() => setSelectedEditItem(null)}
            onSuccess={fetchSpareParts}
          />

          <ImportExcelModal
            isOpen={isImportModalOpen}
            onClose={() => setIsImportModalOpen(false)}
            onSuccess={fetchSpareParts}
          />

          <AddUserModal
            isOpen={isAddUserModalOpen}
            onClose={() => setIsAddUserModalOpen(false)}
          />
        </>
      )}

      {/* CHAT DRAWER */}
      {isLoggedIn && (
        <ChatDrawer
          isOpen={isChatOpen}
          onClose={() => setIsChatOpen(false)}
          currentUser={currentUser}
          spareParts={items}
          onSelectPart={(part) => {
            setIsChatOpen(false);
            setSelectedDetailItem(part);
          }}
        />
      )}
    </AppShell>
  );
}