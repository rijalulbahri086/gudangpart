'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '@/app/lib/supabase';
import {
  Cpu,
  ExternalLink,
  FileText,
  FileCheck2,
  Loader2,
  Package,
  Search,
  MapPin,
  ChevronRight,
} from 'lucide-react';
import AppShell from '@/app/components/AppShell';
import PartDetailModal from '@/app/components/PartDetailModal';
import RequestModal from '@/app/components/RequestModal';
import { MASTER_MACHINE_LIST, getMachineManualLink } from '@/constants/machines';
import type { SparePart, UserSession } from '@/types/gudang';

type ManualFilter = 'ALL' | 'AVAILABLE' | 'MISSING';

export default function MachineManualsPage() {
  const [selectedMachine, setSelectedMachine] = useState<string>(() => {
    const firstWithManual = MASTER_MACHINE_LIST.find((m) => !!getMachineManualLink(m));
    return firstWithManual || MASTER_MACHINE_LIST[0];
  });
  const [manualFilter, setManualFilter] = useState<ManualFilter>('ALL');
  const [parts, setParts] = useState<SparePart[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Session & Modals
  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  const [selectedDetailItem, setSelectedDetailItem] = useState<SparePart | null>(null);
  const [requestItem, setRequestItem] = useState<{ item: SparePart; type: 'MASUK' | 'KELUAR' } | null>(null);

  const checkSession = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      setCurrentUser(null);
      return;
    }
    const { data: profile } = await supabase
      .from('users')
      .select('full_name, username, role')
      .eq('id', session.user.id)
      .maybeSingle();

    setCurrentUser({
      id: session.user.id,
      email: session.user.email,
      name: profile?.full_name || profile?.username || session.user.email,
      role: profile?.role || 'TEKNISI',
    });
  }, []);

  const fetchPartsByMachine = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('spare_parts')
        .select('*')
        .eq('machine_target', selectedMachine)
        .order('name', { ascending: true });

      if (error) throw error;
      setParts((data as SparePart[]) || []);
    } catch (err) {
      console.error('Error fetching parts:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedMachine]);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

  useEffect(() => {
    fetchPartsByMachine();
  }, [fetchPartsByMachine]);

  // Sinkronisasi tombol Back HP saat modal detail terbuka
  useEffect(() => {
    const handlePopState = () => {
      if (selectedDetailItem) setSelectedDetailItem(null);
    };
    if (selectedDetailItem) {
      window.history.pushState({ modalOpen: true }, '');
      window.addEventListener('popstate', handlePopState);
    }
    return () => window.removeEventListener('popstate', handlePopState);
  }, [selectedDetailItem]);

  const handleCloseDetail = () => {
    if (selectedDetailItem) {
      window.history.back();
    }
    setSelectedDetailItem(null);
  };

  const machineStats = useMemo(() => {
    const available = MASTER_MACHINE_LIST.filter((m) => !!getMachineManualLink(m)).length;
    return {
      total: MASTER_MACHINE_LIST.length,
      available,
      missing: MASTER_MACHINE_LIST.length - available,
    };
  }, []);

  const visibleMachines = useMemo(() => {
    if (manualFilter === 'AVAILABLE') {
      return MASTER_MACHINE_LIST.filter((m) => !!getMachineManualLink(m));
    }
    if (manualFilter === 'MISSING') {
      return MASTER_MACHINE_LIST.filter((m) => !getMachineManualLink(m));
    }
    return MASTER_MACHINE_LIST;
  }, [manualFilter]);

  const manualLink = getMachineManualLink(selectedMachine);

  const filteredParts = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return parts;
    return parts.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.part_number?.toLowerCase().includes(q) ||
        p.sku?.toLowerCase().includes(q) ||
        p.rack_location?.toLowerCase().includes(q)
    );
  }, [parts, searchQuery]);

  const isLoggedIn = !!currentUser;

  return (
    <AppShell
      title="Manual Book Mesin"
      subtitle="Status dokumen panduan teknis & daftar spare part per unit mesin"
      currentUser={currentUser}
    >
      <div className="space-y-5">
        {/* PILIH UNIT MESIN — GRID KOMPAK DENGAN INDIKATOR STATUS PDF */}
        <section className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Pilih Unit Mesin
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                <b className="text-emerald-600 dark:text-emerald-400">{machineStats.available}</b> dari{' '}
                <b>{machineStats.total}</b> mesin sudah memiliki Manual Book
              </p>
            </div>

            <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setManualFilter('ALL')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                  manualFilter === 'ALL'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Semua ({machineStats.total})
              </button>
              <button
                type="button"
                onClick={() => setManualFilter('AVAILABLE')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                  manualFilter === 'AVAILABLE'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400'
                }`}
              >
                Ada Manual ({machineStats.available})
              </button>
              <button
                type="button"
                onClick={() => setManualFilter('MISSING')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                  manualFilter === 'MISSING'
                    ? 'bg-slate-700 dark:bg-slate-600 text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Belum Ada ({machineStats.missing})
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2">
            {visibleMachines.map((machine) => {
              const isSelected = selectedMachine === machine;
              const hasManual = !!getMachineManualLink(machine);

              return (
                <button
                  key={machine}
                  type="button"
                  onClick={() => {
                    setSelectedMachine(machine);
                    setSearchQuery('');
                  }}
                  className={`text-left px-3 py-2.5 rounded-xl border text-xs transition flex flex-col justify-between gap-1.5 ${
                    isSelected
                      ? 'bg-blue-600 border-blue-600 text-white shadow-sm shadow-blue-600/20'
                      : hasManual
                        ? 'bg-emerald-50/50 dark:bg-emerald-500/10 border-emerald-200/80 dark:border-emerald-500/30 text-slate-800 dark:text-slate-100 hover:border-emerald-400 dark:hover:border-emerald-500/60'
                        : 'bg-slate-50/80 dark:bg-slate-800/50 border-slate-200/70 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Cpu
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isSelected
                          ? 'text-white'
                          : hasManual
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-400'
                      }`}
                    />
                    <span className="font-semibold truncate">{machine}</span>
                  </div>

                  <div className="flex items-center gap-1 text-[10px]">
                    {hasManual ? (
                      <span
                        className={`inline-flex items-center gap-1 font-bold ${
                          isSelected ? 'text-blue-100' : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        <FileCheck2 className="w-3 h-3 shrink-0" />
                        Manual Tersedia
                      </span>
                    ) : (
                      <span
                        className={`font-medium ${
                          isSelected ? 'text-blue-200' : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        Belum diunggah
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* KARTU INFORMASI UTAMA MESIN TERPILIH */}
        <section className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400 px-2.5 py-0.5 rounded-lg uppercase">
                Unit Aktif
              </span>
              {manualLink ? (
                <span className="text-[10px] font-bold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 px-2.5 py-0.5 rounded-lg">
                  Dokumen Tersedia
                </span>
              ) : (
                <span className="text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 px-2.5 py-0.5 rounded-lg">
                  Belum Ada Dokumen
                </span>
              )}
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-2">
              {selectedMachine}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Akses dokumen panduan teknis dan klik spare part di bawah untuk melihat detail lengkapnya.
            </p>
          </div>

          {manualLink ? (
            <a
              href={manualLink}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl text-xs font-bold transition shadow-xs shrink-0"
            >
              <FileText className="w-4 h-4" /> Buka Manual Book <ExternalLink className="w-3.5 h-3.5" />
            </a>
          ) : (
            <div className="bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 px-4 py-2.5 rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-700 shrink-0">
              Dokumen Manual Book belum diunggah
            </div>
          )}
        </section>

        {/* DAFTAR SPARE PART TERKAIT MESIN INI (KLIK UNTUK DETAIL) */}
        <section className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Package className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              Spare Part Terkait ({filteredParts.length} Item)
            </h3>

            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama part, PN, SKU, atau rak..."
                className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500 transition"
              />
            </div>
          </div>

          {loading ? (
            <div className="text-center py-12 text-slate-400 flex flex-col items-center gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-blue-600 dark:text-blue-400" />
              <span className="text-xs">Memuat daftar komponen...</span>
            </div>
          ) : filteredParts.length === 0 ? (
            <div className="text-center py-12 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 text-slate-400 text-xs">
              Belum ada spare part yang didaftarkan khusus untuk mesin {selectedMachine}.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 min-[900px]:grid-cols-3 gap-3">
              {filteredParts.map((part) => {
                const isOut = Number(part.stock) <= 0;
                const isLow = Number(part.stock) > 0 && Number(part.stock) <= Number(part.min_stock);

                return (
                  <button
                    key={part.id}
                    type="button"
                    onClick={() => setSelectedDetailItem(part)}
                    className="text-left p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 hover:bg-white dark:hover:bg-slate-800 hover:border-blue-400 dark:hover:border-blue-500/60 hover:shadow-sm transition flex items-center gap-3 group"
                  >
                    <div className="w-14 h-14 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700 shrink-0 flex items-center justify-center overflow-hidden p-1">
                      {part.image_url ? (
                        <img
                          src={part.image_url}
                          alt={part.name}
                          loading="lazy"
                          className="max-w-full max-h-full object-contain group-hover:scale-105 transition"
                        />
                      ) : (
                        <Package className="w-6 h-6 text-slate-300 dark:text-slate-600" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <h4 className="font-bold text-slate-900 dark:text-slate-100 text-xs line-clamp-1 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition">
                        {part.name}
                      </h4>
                      <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate">
                        PN: <b className="text-slate-700 dark:text-slate-300">{part.part_number || '-'}</b>
                      </p>
                      <div className="flex items-center justify-between gap-2 text-[10px]">
                        <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 truncate">
                          <MapPin className="w-3 h-3 text-blue-500 shrink-0" />
                          {part.rack_location || '-'}
                        </span>
                        <span
                          className={`font-bold tabular-nums shrink-0 ${
                            isOut
                              ? 'text-rose-600 dark:text-rose-400'
                              : isLow
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-blue-600 dark:text-blue-400'
                          }`}
                        >
                          {part.stock} {part.unit}
                        </span>
                      </div>
                    </div>

                    <ChevronRight className="w-4 h-4 text-slate-300 dark:text-slate-600 group-hover:text-blue-500 shrink-0 transition" />
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* MODAL DETAIL SPARE PART */}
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
          onSuccess={fetchPartsByMachine}
        />
      )}
    </AppShell>
  );
}