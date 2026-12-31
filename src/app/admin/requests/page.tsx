'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/app/lib/supabase';
import { useRouter } from 'next/navigation';
import {
  Check,
  X,
  RefreshCw,
  Package,
  User,
  FileText,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import AppShell from '@/app/components/AppShell';
import { showToast } from '@/app/lib/toast';
import type { UserSession } from '@/types/gudang';

interface StockRequest {
  id: string;
  spare_part_id: string | null;
  requester_id: string;
  type: 'MASUK' | 'KELUAR';
  quantity: number;
  notes: string;
  proof_image_url: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  created_at: string;
  machine_line?: string | null;
  machine_name?: string | null;
  spare_parts: {
    name: string;
    stock: number;
    unit: string;
  } | null;
  requester: {
    full_name: string;
    email: string;
  } | null;
}

export default function AdminRequestsPage() {
  const router = useRouter();
  const [requests, setRequests] = useState<StockRequest[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [authorized, setAuthorized] = useState<boolean>(false);
  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const fetchRequests = async () => {
    setLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        router.replace('/login');
        return;
      }

      // Pastikan pengguna memiliki role ADMIN sebelum mengakses halaman approval
      const { data: profile } = await supabase
        .from('users')
        .select('full_name, username, role')
        .eq('id', session.user.id)
        .maybeSingle();

      if (profile?.role !== 'ADMIN') {
        showToast('Akses ditolak! Halaman ini khusus untuk Admin.', 'error');
        router.replace('/');
        return;
      }

      setCurrentUser({
        id: session.user.id,
        email: session.user.email,
        name: profile?.full_name || profile?.username || session.user.email,
        role: profile.role,
      });
      setAuthorized(true);

      const { data, error } = await supabase
        .from('stock_requests')
        .select(`
          id,
          spare_part_id,
          requester_id,
          type,
          quantity,
          notes,
          proof_image_url,
          status,
          created_at,
          machine_line,
          machine_name,
          spare_parts (name, stock, unit),
          requester:users!requester_id (full_name, email)
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setRequests((data as unknown as StockRequest[]) || []);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Terjadi kesalahan.';
      console.error('Error fetching requests:', msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleApprove = async (req: StockRequest) => {
    setProcessingId(req.id);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user?.id) {
        router.replace('/login');
        return;
      }

      // 1. Coba gunakan fungsi RPC atomik di Supabase (menghindari race condition)
      const { error: rpcError } = await supabase.rpc('approve_stock_request', {
        p_request_id: req.id,
      });

      if (!rpcError) {
        showToast('Pengajuan disetujui secara atomik & tercatat di histori.', 'success');
        fetchRequests();
        return;
      }

      // Jika error BUKAN karena fungsi RPC belum dipasang, lempar langsung
      const isMissingRpc =
        rpcError.code === 'PGRST202' ||
        rpcError.code === '42883' ||
        rpcError.message.toLowerCase().includes('approve_stock_request');

      if (!isMissingRpc) {
        throw new Error(rpcError.message);
      }

      // 2. Fallback aman jika migrasi RPC belum dijalankan di database Supabase
      let currentStock = 0;
      let newStock = 0;

      if (req.spare_part_id) {
        // Ambil stok terbaru dari DB agar tidak menggunakan angka stale dari state
        const { data: freshPart, error: partFetchError } = await supabase
          .from('spare_parts')
          .select('stock')
          .eq('id', req.spare_part_id)
          .single();

        if (partFetchError || !freshPart) {
          throw new Error('Gagal membaca stok terbaru spare part.');
        }

        currentStock = freshPart.stock;
        newStock =
          req.type === 'MASUK'
            ? currentStock + req.quantity
            : currentStock - req.quantity;

        if (newStock < 0) {
          showToast(`Gagal: Sisa stok barang tidak mencukupi (tersedia: ${currentStock}).`, 'error');
          setProcessingId(null);
          return;
        }
      }

      // Tandai request APPROVED hanya jika status masih PENDING
      const { data: updatedReq, error: reqError } = await supabase
        .from('stock_requests')
        .update({
          status: 'APPROVED',
          approved_by: session.user.id,
        })
        .eq('id', req.id)
        .eq('status', 'PENDING')
        .select('id')
        .maybeSingle();

      if (reqError) throw reqError;
      if (!updatedReq) {
        throw new Error('Request ini sudah diproses sebelumnya.');
      }

      if (req.spare_part_id) {
        const { error: stockError } = await supabase
          .from('spare_parts')
          .update({ stock: newStock })
          .eq('id', req.spare_part_id);

        if (stockError) throw stockError;
      }

      const { error: logError } = await supabase
        .from('stock_logs')
        .insert({
          request_id: req.id,
          spare_part_id: req.spare_part_id,
          actor_id: req.requester_id,
          type: req.type,
          quantity: req.quantity,
          stock_before: currentStock,
          stock_after: newStock,
          machine_line: req.machine_line || null,
          machine_name: req.machine_name || null,
        });

      if (logError) {
        console.error('Gagal mencatat log:', logError.message);
      }

      showToast('Pengajuan berhasil disetujui & tercatat di histori.', 'success');
      fetchRequests();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Terjadi kesalahan.';
      showToast(`Terjadi kesalahan: ${msg}`, 'error');
    } finally {
      setProcessingId(null);
    }
  };

  const handleReject = async (reqId: string) => {
    const confirmReject = confirm('Apakah Anda yakin ingin menolak pengajuan ini?');
    if (!confirmReject) return;

    setProcessingId(reqId);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const { error } = await supabase
        .from('stock_requests')
        .update({
          status: 'REJECTED',
          approved_by: session?.user?.id || null,
        })
        .eq('id', reqId)
        .eq('status', 'PENDING');

      if (error) throw error;

      showToast('Pengajuan berhasil ditolak.', 'info');
      fetchRequests();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Terjadi kesalahan.';
      showToast(`Gagal menolak pengajuan: ${msg}`, 'error');
    } finally {
      setProcessingId(null);
    }
  };

  const pendingTotal = requests.filter((r) => r.status === 'PENDING').length;

  return (
    <AppShell
      title="Persetujuan Stok"
      subtitle="Persetujuan pengajuan barang dari teknisi gudang"
      currentUser={currentUser ?? undefined}
      pendingCount={pendingTotal}
      headerActions={
        <button
          type="button"
          onClick={fetchRequests}
          className="inline-flex items-center gap-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition text-xs font-semibold"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline">Muat Ulang</span>
        </button>
      }
    >
      <div className="max-w-5xl mx-auto">
        {!authorized || loading ? (
          <div className="text-center py-16 text-slate-500 dark:text-slate-400 flex flex-col items-center gap-2">
            <Loader2 className="w-8 h-8 animate-spin text-blue-600 dark:text-blue-400" />
            <span>{!authorized ? 'Memverifikasi akses Admin...' : 'Memuat pengajuan stok...'}</span>
          </div>
        ) : requests.length === 0 ? (
          <div className="text-center py-16 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 shadow-xs p-6">
            <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto mb-3" />
            <h3 className="font-bold text-slate-800 dark:text-slate-100 text-lg mb-1">Semua Pengajuan Selesai</h3>
            <p className="text-sm text-slate-400">Belum ada request pengajuan stok baru saat ini.</p>
          </div>
        ) : (
          <div className="space-y-3.5">
            {requests.map((req) => {
              const isPending = req.status === 'PENDING';
              const rawNotes = req.notes || '';
              const legacyPhotoMatch = rawNotes.match(/Foto:\s*(https?:\/\/[^\s]+)/i);
              const proofUrl = req.proof_image_url || legacyPhotoMatch?.[1] || null;
              const cleanNotes = rawNotes
                .replace(/\|?\s*Foto:\s*https?:\/\/[^\s]+/gi, '')
                .replace(/^\s*\|\s*|\s*\|\s*$/g, '')
                .trim();

              return (
                <div
                  key={req.id}
                  className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs hover:shadow-md transition flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 overflow-hidden"
                >
                  <div className="flex-1 min-w-0 w-full space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                          req.type === 'MASUK'
                            ? 'bg-emerald-100 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-400'
                            : 'bg-amber-100 dark:bg-amber-500/15 text-amber-800 dark:text-amber-400'
                        }`}
                      >
                        {req.type === 'MASUK' ? 'STOK MASUK' : 'STOK KELUAR'}
                      </span>

                      <span
                        className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                          req.status === 'APPROVED'
                            ? 'bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                            : req.status === 'REJECTED'
                              ? 'bg-rose-100 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400'
                              : 'bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {req.status}
                      </span>

                      <span className="text-xs text-slate-400 dark:text-slate-500">
                        {new Date(req.created_at).toLocaleString('id-ID', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </span>
                    </div>

                    <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2 break-words [overflow-wrap:anywhere]">
                      <Package className="w-5 h-5 text-blue-500 shrink-0" />
                      <span className="min-w-0">
                        {req.spare_parts?.name || (req.spare_part_id ? 'Barang Dihapus' : 'Maintenance / Tanpa Part')}
                      </span>
                    </h3>

                    <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm text-slate-600 dark:text-slate-300">
                      <div className="flex items-center gap-1">
                        <User className="w-4 h-4 text-slate-400 shrink-0" />
                        <span>
                          Pemohon: <b>{req.requester?.full_name || 'Teknisi'}</b>
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                        <span>
                          Jumlah:{' '}
                          <b className="text-blue-600 dark:text-blue-400 tabular-nums">
                            {req.quantity} {req.spare_parts?.unit || 'Pcs'}
                          </b>
                        </span>
                      </div>
                    </div>

                    {(req.machine_line || req.machine_name) && (
                      <div className="inline-block bg-amber-50 dark:bg-amber-500/10 border border-amber-200/70 dark:border-amber-500/30 text-amber-900 dark:text-amber-300 text-xs px-2.5 py-1 rounded-lg font-semibold">
                        Target: {req.machine_line || '-'} ({req.machine_name || '-'})
                      </div>
                    )}

                    <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/70 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 break-words [overflow-wrap:anywhere]">
                      <b>Catatan Pemohon:</b> &quot;{cleanNotes || 'Tanpa alasan.'}&quot;
                    </p>
                  </div>

                  <div className="flex items-center gap-4 w-full lg:w-auto justify-between lg:justify-end border-t lg:border-t-0 pt-3 lg:pt-0 border-slate-100 dark:border-slate-800 shrink-0">
                    {proofUrl && (
                      <a
                        href={proofUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="w-16 h-16 bg-slate-100 dark:bg-slate-800 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 shrink-0 flex items-center justify-center p-0.5"
                        title="Lihat foto bukti"
                      >
                        <img
                          src={proofUrl}
                          alt="Bukti"
                          className="max-w-full max-h-full object-contain"
                        />
                      </a>
                    )}

                    {isPending ? (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleReject(req.id)}
                          disabled={processingId === req.id}
                          className="flex items-center gap-1 bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30 px-3.5 py-2 rounded-xl text-xs font-bold transition disabled:opacity-50"
                        >
                          <X className="w-4 h-4" /> Tolak
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApprove(req)}
                          disabled={processingId === req.id}
                          className="flex items-center gap-1 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-xs font-bold transition shadow-xs disabled:opacity-50"
                        >
                          {processingId === req.id ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Check className="w-4 h-4" />
                          )}
                          Setujui
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400 dark:text-slate-500 font-medium">
                        Selesai Diproses
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}