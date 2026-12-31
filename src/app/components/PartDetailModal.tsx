'use client';

import { useState, useEffect } from 'react';
import { X, MapPin, Tag, Cpu, AlertTriangle, Package, Image as ImageIcon, ShieldCheck, Maximize2 } from 'lucide-react';
import type { SparePart } from '@/types/gudang';

interface PartDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  item: SparePart | null;
  onOpenRequest?: (item: SparePart, type: 'MASUK' | 'KELUAR') => void;
  canRequest?: boolean;
}

export default function PartDetailModal({
  isOpen,
  onClose,
  item,
  onOpenRequest,
  canRequest = false,
}: PartDetailModalProps) {
  // State untuk preview full foto
  const [isImagePreviewOpen, setIsImagePreviewOpen] = useState<boolean>(false);

  // Lock background scroll & handle tombol ESC
  useEffect(() => {
    if (!isOpen) return;

    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isImagePreviewOpen) {
          setIsImagePreviewOpen(false);
        } else {
          onClose();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = 'unset';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose, isImagePreviewOpen]);

  if (!isOpen || !item) return null;

  const isLowStock = Number(item.stock) <= Number(item.min_stock);

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 pt-[max(2rem,env(safe-area-inset-top))] backdrop-blur-sm overflow-y-auto"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div
          className="relative my-auto w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-2xl transition-all"
          onMouseDown={(e) => e.stopPropagation()}
        >
          {/* Tombol Close */}
          <button
            type="button"
            onClick={onClose}
            className="absolute right-4 top-4 z-10 rounded-xl bg-slate-100 dark:bg-slate-800 p-2 text-slate-500 dark:text-slate-300 transition hover:bg-slate-200 dark:hover:bg-slate-700 hover:text-slate-800 dark:hover:text-white"
            title="Tutup"
          >
            <X className="h-5 w-5" />
          </button>

          {/* Gambar Produk (object-contain agar foto vertikal & horizontal tampil utuh) */}
          <div className="relative mb-6 h-64 w-full overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex items-center justify-center p-2 group">
            {item.image_url ? (
              <>
                <img
                  src={item.image_url}
                  alt={item.name}
                  onClick={() => setIsImagePreviewOpen(true)}
                  className="max-h-full max-w-full object-contain rounded-lg cursor-pointer transition-transform duration-300 group-hover:scale-[1.03]"
                  title="Klik untuk memperbesar foto"
                />
                <button
                  type="button"
                  onClick={() => setIsImagePreviewOpen(true)}
                  className="absolute bottom-3 right-3 bg-slate-900/80 hover:bg-slate-900 text-white text-xs font-semibold px-2.5 py-1.5 rounded-lg backdrop-blur-xs flex items-center gap-1.5 transition sm:opacity-0 sm:group-hover:opacity-100 shadow-md"
                >
                  <Maximize2 className="w-3.5 h-3.5" /> Perbesar
                </button>
              </>
            ) : (
              <div className="flex flex-col items-center text-slate-400 dark:text-slate-500">
                <ImageIcon className="w-12 h-12 mb-2" />
                <span className="text-xs font-medium">Foto fisik barang belum tersedia</span>
              </div>
            )}

            {/* Badges Kondisi & Grade */}
            <div className="absolute top-3 left-3 flex gap-2 flex-wrap pointer-events-none">
              <span className="bg-slate-900/85 text-white text-xs font-semibold px-2.5 py-1 rounded-lg backdrop-blur-xs">
                {item.condition}
              </span>
              <span
                className={`text-xs font-bold px-2.5 py-1 rounded-lg shadow-xs ${
                  item.grade === 'ORIGINAL'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-sky-600 text-white'
                }`}
              >
                {item.grade || 'ORIGINAL'}
              </span>
            </div>
          </div>

          {/* Info Judul & Kode */}
          <div className="mb-6">
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-tight mb-1">
              {item.name}
            </h2>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400 font-mono">
              {item.part_number && (
                <span>
                  PN: <strong className="text-slate-700 dark:text-slate-200">{item.part_number}</strong>
                </span>
              )}
              {item.sku && (
                <span>
                  SKU: <strong className="text-slate-700 dark:text-slate-200">{item.sku}</strong>
                </span>
              )}
              {item.category && (
                <span>
                  Kategori: <strong className="text-slate-700 dark:text-slate-200">{item.category}</strong>
                </span>
              )}
            </div>
          </div>

          {/* Grid Detail Properti */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-6">
            {/* Lokasi Penyimpanan */}
            <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-xl border border-slate-200/70 dark:border-slate-800 flex items-start gap-3">
              <div className="p-2 bg-blue-100 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 rounded-lg shrink-0">
                <MapPin className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[11px] text-slate-400 dark:text-slate-500 font-medium uppercase tracking-wider block">
                  Lokasi Penyimpanan
                </span>
                <span className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  {item.area_location || 'Area -'} • Rak:{' '}
                  <span className="text-blue-600 dark:text-blue-400">{item.rack_location || '-'}</span>
                </span>
              </div>
            </div>

            {/* Peruntukan Mesin */}
            <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-xl border border-slate-200/70 dark:border-slate-800 flex items-start gap-3">
              <div className="p-2 bg-sky-100 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400 rounded-lg shrink-0">
                <Cpu className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[11px] text-slate-400 dark:text-slate-500 font-medium uppercase tracking-wider block">
                  Peruntukan Mesin
                </span>
                <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  {item.machine_target || 'Umum / Semua Mesin'}
                </span>
              </div>
            </div>

            {/* Sisa Stok */}
            <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-xl border border-slate-200/70 dark:border-slate-800 flex items-start gap-3">
              <div
                className={`p-2 rounded-lg shrink-0 ${
                  isLowStock
                    ? 'bg-rose-100 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400'
                    : 'bg-emerald-100 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                }`}
              >
                <Package className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[11px] text-slate-400 dark:text-slate-500 font-medium uppercase tracking-wider block">
                  Status Stok
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`text-base font-bold tabular-nums ${
                      isLowStock ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {item.stock} {item.unit}
                  </span>
                  {isLowStock && (
                    <span className="inline-flex items-center gap-1 text-[10px] bg-rose-100 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400 px-2 py-0.5 rounded-full font-bold">
                      <AlertTriangle className="w-3 h-3" /> Menipis (Min: {item.min_stock})
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Kualitas / Grade */}
            <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-xl border border-slate-200/70 dark:border-slate-800 flex items-start gap-3">
              <div className="p-2 bg-amber-100 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 rounded-lg shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[11px] text-slate-400 dark:text-slate-500 font-medium uppercase tracking-wider block">
                  Kualitas Part
                </span>
                <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  Grade: <b>{item.grade || 'ORIGINAL'}</b> ({item.condition})
                </span>
              </div>
            </div>
          </div>

          {/* Alias / Kata Kunci */}
          {item.aliases && item.aliases.length > 0 && (
            <div className="mb-6 bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-xl border border-slate-200/70 dark:border-slate-800">
              <span className="text-[11px] text-slate-400 dark:text-slate-500 font-medium uppercase tracking-wider flex items-center gap-1 mb-2">
                <Tag className="w-3.5 h-3.5" /> Kata Kunci / Sebutan Lain
              </span>
              <div className="flex flex-wrap gap-1.5">
                {item.aliases.map((alias, idx) => (
                  <span
                    key={idx}
                    className="bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs px-2.5 py-1 rounded-lg font-medium"
                  >
                    {alias}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-800 gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition text-xs sm:text-sm font-semibold"
            >
              Tutup
            </button>

            {canRequest && onOpenRequest && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenRequest(item, 'MASUK');
                  }}
                  className="px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs sm:text-sm font-semibold transition shadow-xs"
                >
                  + Tambah Stok
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenRequest(item, 'KELUAR');
                  }}
                  className="px-3.5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs sm:text-sm font-semibold transition shadow-xs"
                >
                  Ambil Stok
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* MODAL PREVIEW FULL FOTO (Full Screen) */}
      {isImagePreviewOpen && item.image_url && (
        <div 
          className="fixed inset-0 z-60 bg-black/90 flex items-center justify-center p-4 backdrop-blur-md"
          onClick={() => setIsImagePreviewOpen(false)}
        >
          <button
            type="button"
            onClick={() => setIsImagePreviewOpen(false)}
            className="absolute top-4 right-4 z-10 rounded-xl bg-white/10 hover:bg-white/20 p-2 text-white transition"
            title="Tutup Preview"
          >
            <X className="h-6 w-6" />
          </button>
          
          <div className="relative max-w-5xl max-h-[90vh] w-full h-full flex items-center justify-center">
            <img
              src={item.image_url}
              alt={item.name}
              className="max-h-full max-w-full object-contain rounded-lg shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        </div>
      )}
    </>
  );
}