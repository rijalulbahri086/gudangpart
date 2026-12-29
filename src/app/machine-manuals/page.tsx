'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/app/lib/supabase';
import {
  Cpu,
  ExternalLink,
  FileText,
  Loader2,
  Package,
  Search,
} from 'lucide-react';
import AppShell from '@/app/components/AppShell';
import { MASTER_MACHINE_LIST, getMachineManualLink } from '@/constants/machines';

interface SparePartManualItem {
  id: string;
  name: string;
  part_number: string | null;
  machine_target: string;
  stock: number;
  unit: string;
}

export default function MachineManualsPage() {
  const [selectedMachine, setSelectedMachine] = useState<string>(MASTER_MACHINE_LIST[0]);
  const [parts, setParts] = useState<SparePartManualItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');

  useEffect(() => {
    const fetchPartsByMachine = async () => {
      setLoading(true);
      try {
        const { data, error } = await supabase
          .from('spare_parts')
          .select('id, name, part_number, machine_target, stock, unit')
          .eq('machine_target', selectedMachine)
          .order('name', { ascending: true });

        if (error) throw error;
        setParts(data || []);
      } catch (err) {
        console.error('Error fetching parts:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchPartsByMachine();
  }, [selectedMachine]);

  const manualLink = getMachineManualLink(selectedMachine);

  const filteredParts = parts.filter(
    (p) =>
      !searchQuery ||
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.part_number?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <AppShell
      title="Manual Book Mesin"
      subtitle="Panduan teknis dan daftar spare part per unit mesin"
    >
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-5">
        {/* SIDEBAR PILIH MESIN */}
        <div className="lg:col-span-1 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs h-fit space-y-2">
          <h2 className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider px-2 mb-2">
            Pilih Unit Mesin
          </h2>
          <div className="space-y-1 max-h-[65vh] overflow-y-auto pr-1">
            {MASTER_MACHINE_LIST.map((machine) => {
              const isSelected = selectedMachine === machine;
              return (
                <button
                  key={machine}
                  type="button"
                  onClick={() => {
                    setSelectedMachine(machine);
                    setSearchQuery('');
                  }}
                  className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-semibold transition flex items-center justify-between ${
                    isSelected
                      ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/20'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="flex items-center gap-2 truncate">
                    <Cpu className={`w-4 h-4 shrink-0 ${isSelected ? 'text-white' : 'text-slate-400'}`} />
                    {machine}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* KONTEN DETAIL MANUAL BOOK & SPARE PART */}
        <div className="lg:col-span-3 space-y-4">
          <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <span className="text-[10px] font-bold bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400 px-2.5 py-1 rounded-lg uppercase">
                Unit Aktif
              </span>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-2">
                {selectedMachine}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Akses dokumen panduan teknis dan daftar komponen yang terdaftar untuk mesin ini.
              </p>
            </div>

            {manualLink ? (
              <a
                href={manualLink}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl text-xs font-bold transition shadow-xs shrink-0"
              >
                <FileText className="w-4 h-4" /> Buka Dokumen PDF <ExternalLink className="w-3.5 h-3.5" />
              </a>
            ) : (
              <div className="bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 px-4 py-2.5 rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-700">
                Dokumen Manual Book belum diunggah
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Package className="w-4 h-4 text-blue-600 dark:text-blue-400" /> Spare Part Terkait ({filteredParts.length} Item)
              </h3>

              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari part mesin ini..."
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filteredParts.map((part) => (
                  <div
                    key={part.id}
                    className="p-3.5 rounded-xl border border-slate-200/70 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 hover:bg-slate-100/70 dark:hover:bg-slate-800 transition space-y-1"
                  >
                    <h4 className="font-bold text-slate-900 dark:text-slate-100 text-xs">{part.name}</h4>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span>
                        PN: <b className="font-mono text-slate-700 dark:text-slate-300">{part.part_number || '-'}</b>
                      </span>
                      <span className="font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
                        Stok: {part.stock} {part.unit}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}