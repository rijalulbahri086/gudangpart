'use client';

import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/app/lib/supabase';
import { X, Camera, Image as ImageIcon, Loader2, PackagePlus, Trash2 } from 'lucide-react';
import { compressImage } from '@/app/lib/imageCompressor';
import { showToast } from '@/app/lib/toast';
import { MASTER_MACHINE_LIST } from '@/constants/machines';

interface AddPartModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function AddPartModal({ isOpen, onClose, onSuccess }: AddPartModalProps) {
  const [name, setName] = useState('');
  const [partNumber, setPartNumber] = useState('');
  const [sku, setSku] = useState('');
  const [aliases, setAliases] = useState('');
  const [category, setCategory] = useState('');
  const [areaLocation, setAreaLocation] = useState('');
  const [rackLocation, setRackLocation] = useState('');
  const [machineTarget, setMachineTarget] = useState('Umum / All Machine');

  const [condition, setCondition] = useState<'BARU' | 'BEKAS'>('BARU');
  const [grade, setGrade] = useState<'ORIGINAL' | 'PABRIKASI'>('ORIGINAL');

  const [stock, setStock] = useState<string>('0');
  const [minStock, setMinStock] = useState<string>('1');
  const [unit, setUnit] = useState('Pcs');

  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [compressing, setCompressing] = useState(false); // State indikator kompresi
  const [errorMsg, setErrorMsg] = useState('');

  // Clean-up Blob URL untuk mencegah memory leak
  const clearPreviewUrl = useCallback(() => {
    setPreviewUrl((prev) => {
      if (prev && prev.startsWith('blob:')) {
        URL.revokeObjectURL(prev);
      }
      return null;
    });
  }, []);

  const resetForm = useCallback(() => {
    setName('');
    setPartNumber('');
    setSku('');
    setAliases('');
    setCategory('');
    setAreaLocation('');
    setRackLocation('');
    setMachineTarget('Umum / All Machine');
    setCondition('BARU');
    setGrade('ORIGINAL');
    setStock('0');
    setMinStock('1');
    setUnit('Pcs');
    setImageFile(null);
    clearPreviewUrl();
    setErrorMsg('');
  }, [clearPreviewUrl]);

  // Reset form saat modal dibuka/ditutup
  useEffect(() => {
    if (!isOpen) {
      resetForm();
    }
  }, [isOpen, resetForm]);

  if (!isOpen) return null;

  const handleClose = () => {
    if (uploading || compressing) return;
    resetForm();
    onClose();
  };

  // 🟢 PERBAIKAN UTAMA: Kompresi langsung saat file dipilih (Aman untuk HP)
  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    e.target.value = '';
    if (!file) return;

    if (file.size > 25 * 1024 * 1024) {
      setErrorMsg('Ukuran file foto terlalu besar (maksimal 25 MB).');
      return;
    }

    clearPreviewUrl();
    setErrorMsg('');
    setCompressing(true);

    try {
      // Kompresi otomatis langsung di-trigger
      const compressedFile = await compressImage(file, 1600, 0.7);
      setImageFile(compressedFile);
      setPreviewUrl(URL.createObjectURL(compressedFile));
    } catch (err) {
      console.warn('Gagal kompresi otomatis, menggunakan file asli:', err);
      setImageFile(file);
      setPreviewUrl(URL.createObjectURL(file));
    } finally {
      setCompressing(false);
    }
  };

  const handleRemoveImage = () => {
    setImageFile(null);
    clearPreviewUrl();
  };

  const uploadImage = async (file: File): Promise<string> => {
    const fileName = `master_${Date.now()}_${Math.random().toString(36).substring(2, 10)}.jpg`;
    const filePath = `products/${fileName}`;

    const { error: uploadError } = await supabase.storage.from('sparepart-images').upload(filePath, file, {
      cacheControl: '3600',
      upsert: true,
      contentType: 'image/jpeg',
    });

    if (uploadError) {
      throw new Error(`Gagal mengunggah foto produk: ${uploadError.message}`);
    }

    const { data: publicUrlData } = supabase.storage.from('sparepart-images').getPublicUrl(filePath);

    if (!publicUrlData?.publicUrl) {
      throw new Error('URL foto produk tidak berhasil dibuat.');
    }

    return publicUrlData.publicUrl;
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (uploading || compressing) return;
    setUploading(true);
    setErrorMsg('');

    try {
      if (!name.trim()) throw new Error('Nama barang tidak boleh kosong.');
      if (!unit.trim()) throw new Error('Satuan unit tidak boleh kosong.');

      const finalStock = Number(stock);
      const finalMinStock = Number(minStock);

      if (finalStock < 0) throw new Error('Stok awal tidak boleh kurang dari 0.');
      if (finalMinStock < 0) throw new Error('Minimum stok tidak boleh kurang dari 0.');

      // Foto sudah dikompresi di awal saat dipilih, langsung upload ke storage
      let imageUrl: string | null = null;
      if (imageFile) {
        imageUrl = await uploadImage(imageFile);
      }

      // Parsing alias array
      const parsedAliases = aliases
        ? aliases
            .split(',')
            .map((item) => item.trim())
            .filter((item) => item.length > 0)
        : [];

      // Insert ke database Supabase
      const { error: insertError } = await supabase.from('spare_parts').insert({
        name: name.trim(),
        part_number: partNumber.trim() || null,
        sku: sku.trim() || null,
        aliases: parsedAliases.length > 0 ? parsedAliases : null,
        category: category.trim() || null,
        area_location: areaLocation.trim() || null,
        rack_location: rackLocation.trim() || null,
        machine_target: machineTarget.trim() || 'Umum / All Machine',
        condition,
        grade,
        stock: finalStock,
        min_stock: finalMinStock,
        unit: unit.trim() || 'Pcs',
        image_url: imageUrl,
      });

      if (insertError) {
        throw new Error(`Gagal menyimpan data barang: ${insertError.message}`);
      }

      showToast('Master spare part baru berhasil ditambahkan.', 'success');
      resetForm();
      onSuccess();
      onClose();
    } catch (err: unknown) {
      console.error('AddPartModal error:', err);
      const msg = err instanceof Error ? err.message : 'Terjadi kesalahan saat menambahkan barang.';
      setErrorMsg(msg);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 pt-[max(2rem,env(safe-area-inset-top))] backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !uploading && !compressing) handleClose();
      }}
    >
      <div
        className="gp-modal relative flex max-h-[95vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* HEADER MODAL */}
        <div className="flex items-center justify-between border-b border-slate-100 bg-white px-6 py-4">
          <div>
            <div className="flex items-center gap-2 text-blue-600">
              <PackagePlus className="h-6 w-6" />
              <h2 className="text-xl font-bold">Tambah Master Spare Part Baru</h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Masukkan informasi lengkap barang baru ke dalam katalog gudang.
            </p>
          </div>

          <button
            type="button"
            onClick={handleClose}
            disabled={uploading || compressing}
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
            title="Tutup"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* CONTENT */}
        <div className="overflow-y-auto px-6 py-5">
          {errorMsg && (
            <div className="mb-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              <div className="mt-0.5 font-bold">!</div>
              <div>
                <p className="font-semibold">Gagal menyimpan data</p>
                <p className="mt-0.5 text-xs">{errorMsg}</p>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* UPLOAD FOTO PRODUK */}
            <div>
              <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                Foto Produk (Opsional)
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50/80 px-3 py-3.5 text-xs font-semibold text-blue-700 shadow-xs transition hover:border-blue-400 hover:bg-blue-100/80">
                  <Camera className="h-4 w-4 shrink-0 text-blue-600" />
                  <span>{compressing ? 'Memproses...' : 'Buka Kamera'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    disabled={uploading || compressing}
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/80 px-3 py-3.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:border-blue-500 hover:bg-slate-100">
                  <ImageIcon className="h-4 w-4 shrink-0 text-slate-500" />
                  <span>{compressing ? 'Memproses...' : 'Pilih Galeri'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploading || compressing}
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                </label>
              </div>

              {compressing && (
                <div className="mt-3 flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                  <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                  <span>Sedang mengecilkan ukuran foto dari HP...</span>
                </div>
              )}

              {previewUrl && !compressing && (
                <div className="relative mt-3 flex h-40 w-full items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
                  <img src={previewUrl} alt="Preview Fisik Part" className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={handleRemoveImage}
                    disabled={uploading || compressing}
                    className="absolute right-2 top-2 rounded-lg bg-slate-900/80 p-1.5 text-white backdrop-blur-sm transition hover:bg-red-600 disabled:opacity-50"
                    title="Hapus Foto"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>

            {/* INFORMASI UTAMA */}
            <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-4">
              <h3 className="mb-4 text-sm font-bold text-slate-700">Informasi Spare Part</h3>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="md:col-span-2">
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Nama Spare Part <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: Bearing 6204 ZZ"
                    disabled={uploading || compressing}
                    required
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-100"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Part Number
                  </label>
                  <input
                    type="text"
                    value={partNumber}
                    onChange={(e) => setPartNumber(e.target.value)}
                    placeholder="Contoh: PN-6204ZZ-SKF"
                    disabled={uploading || compressing}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-100"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Kode SKU
                  </label>
                  <input
                    type="text"
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    placeholder="Contoh: BRG-001"
                    disabled={uploading || compressing}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-100"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Kata Kunci / Alias Pencarian
                  </label>
                  <input
                    type="text"
                    value={aliases}
                    onChange={(e) => setAliases(e.target.value)}
                    placeholder="Contoh: laher, bantalan peluru, skf"
                    disabled={uploading || compressing}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-100"
                  />
                  <p className="mt-1 text-[10px] text-slate-400">Pisahkan beberapa alias dengan koma.</p>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Kategori
                  </label>
                  <input
                    type="text"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="Contoh: Bearing"
                    disabled={uploading || compressing}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-100"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Peruntukan Mesin
                  </label>
                  <select
                    value={machineTarget}
                    onChange={(e) => setMachineTarget(e.target.value)}
                    disabled={uploading || compressing}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-100"
                  >
                    {MASTER_MACHINE_LIST.map((machine) => (
                      <option key={machine} value={machine}>
                        {machine}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* LOKASI GUDANG */}
            <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-4">
              <h3 className="mb-4 text-sm font-bold text-slate-700">Lokasi Gudang</h3>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Area Gudang
                  </label>
                  <input
                    type="text"
                    value={areaLocation}
                    onChange={(e) => setAreaLocation(e.target.value)}
                    placeholder="Contoh: Area A / GDSP"
                    disabled={uploading || compressing}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-100"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Lokasi Rak
                  </label>
                  <input
                    type="text"
                    value={rackLocation}
                    onChange={(e) => setRackLocation(e.target.value)}
                    placeholder="Contoh: Rak B-02"
                    disabled={uploading || compressing}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-100"
                  />
                </div>
              </div>
            </div>

            {/* STOK DAN KLASIFIKASI */}
            <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-4">
              <h3 className="mb-4 text-sm font-bold text-slate-700">Stok & Klasifikasi</h3>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Stok Awal
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={stock}
                    onChange={(e) => {
                      const cleaned = e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
                      setStock(cleaned);
                    }}
                    onBlur={() => {
                      if (stock === '') setStock('0');
                    }}
                    placeholder="0"
                    disabled={uploading || compressing}
                    required
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-100"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Min. Stok
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={minStock}
                    onChange={(e) => {
                      const cleaned = e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
                      setMinStock(cleaned);
                    }}
                    onBlur={() => {
                      if (minStock === '') setMinStock('0');
                    }}
                    placeholder="0"
                    disabled={uploading || compressing}
                    required
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-100"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Satuan Unit
                  </label>
                  <input
                    type="text"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="Pcs / Box / Roll"
                    disabled={uploading || compressing}
                    required
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-100"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Kondisi
                  </label>
                  <select
                    value={condition}
                    onChange={(e) => setCondition(e.target.value as 'BARU' | 'BEKAS')}
                    disabled={uploading || compressing}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-100"
                  >
                    <option value="BARU">BARU</option>
                    <option value="BEKAS">BEKAS</option>
                  </select>
                </div>

                <div className="sm:col-span-2 lg:col-span-4">
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Grade Spare Part
                  </label>
                  <select
                    value={grade}
                    onChange={(e) => setGrade(e.target.value as 'ORIGINAL' | 'PABRIKASI')}
                    disabled={uploading || compressing}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-100"
                  >
                    <option value="ORIGINAL">ORIGINAL</option>
                    <option value="PABRIKASI">PABRIKASI</option>
                  </select>
                </div>
              </div>
            </div>

            {/* FOOTER */}
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-5">
              <button
                type="button"
                onClick={handleClose}
                disabled={uploading || compressing}
                className="rounded-xl px-5 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Batal
              </button>

              <button
                type="submit"
                disabled={uploading || compressing}
                className="flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-500/25 transition hover:bg-blue-700 active:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {(uploading || compressing) && <Loader2 className="h-4 w-4 animate-spin" />}
                {uploading ? 'Menyimpan...' : compressing ? 'Memproses Foto...' : 'Simpan Barang'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}