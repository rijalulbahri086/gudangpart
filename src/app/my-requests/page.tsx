'use client';

import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/app/lib/supabase';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Clock,
  CheckCircle2,
  XCircle,
  Package,
  RefreshCw,
  FileText,
  Image as ImageIcon,
  Loader2,
  Inbox,
  Settings2,
} from 'lucide-react';
import AppShell from '@/app/components/AppShell';

interface StockRequest {
  id: string;
  type: 'MASUK' | 'KELUAR';
  quantity: number;
  notes: string;
  proof_image_url: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  created_at: string;
  machine_line: string | null;
  machine_name: string | null;
  spare_parts: {
    id: string;
    name: string;
    unit: string;
    part_number: string | null;
  } | null;
}

export default function MyRequestsPage() {
  const router = useRouter();
  const [requests, setRequests] = useState<StockRequest[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [userProfile, setUserProfile] = useState<{ full_name: string; role: string } | null>(null);

  const fetchMyRequests = useCallback(async () => {
    setLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();

      if (!session) {
        router.push('/login');
        return;
      }

      const { data: userData } = await supabase
        .from('users')
        .select('full_name, role')
        .eq('id', session.user.id)
        .maybeSingle();

      setUserProfile(userData || { full_name: session.user.email || 'Teknisi', role: 'TEKNISI' });

      const { data, error } = await supabase
        .from('stock_requests')
        .select(`
          id,
          type,
          quantity,
          notes,
          proof_image_url,
          status,
          created_at,
          machine_line,
          machine_name,
          spare_parts (id, name, unit, part_number)
        `)
        .eq('requester_id', session.user.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setRequests((data as unknown as StockRequest[]) || []);
    } catch (err: unknown) {
      console.error('Error fetching my requests:', err instanceof Error ? err.message : err);
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    fetchMyRequests();

    const channel = supabase
      .channel('my_requests_updates')
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'stock_requests' },
        () => {
          fetchMyRequests();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchMyRequests]);

  const getStatusBadge = (status: 'PENDING' | 'APPROVED' | 'REJECTED') => {
    switch (status) {
      case 'APPROVED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="w-3.5 h-3.5" /> Disetujui
          </span>
        );
      case 'REJECTED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400">
            <XCircle className="w-3.5 h-3.5" /> Ditolak
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400">
            <Clock className="w-3.5 h-3.5" /> Menunggu Approval
          </span>
        );
    }
  };

  return (
    <AppShell
      title="Riwayat Request Saya"
      subtitle={`Pengajuan penambahan dan pengambilan barang oleh ${userProfile?.full_name || 'Teknisi'}`}
      headerActions={
        <button
          type="button"
          onClick={fetchMyRequests}
          className="inline-flex items-center gap-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition text-xs font-semibold"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline">Muat Ulang</span>
        </button>
      }
    >
      <div className="max-w-4xl mx-auto">
        {loading && requests.length === 0 ? (
          <div className="text-center py-16 text-slate-500 dark:text-slate-400 flex flex-col items-center gap-2">
            <Loader2 className="w-8 h-8 animate-spin text-blue-600 dark:text-blue-400" />
            <span>Memuat data pengajuan Anda...</span>
          </div>
        ) : requests.length === 0 ? (
          <div className="text-center py-16 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 shadow-xs p-6">
            <Inbox className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
            <h3 className="font-bold text-slate-800 dark:text-slate-100 text-lg mb-1">Belum Ada Pengajuan</h3>
            <p className="text-sm text-slate-400 mb-4">
              Anda belum pernah membuat request penambahan atau pengambilan stok barang.
            </p>
            <Link
              href="/"
              className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-xl text-sm font-semibold transition"
            >
              Ajukan Request di Katalog
            </Link>
          </div>
        ) : (
          <div className="space-y-3.5">
            {requests.map((req) => {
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
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs hover:shadow-md transition flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 overflow-hidden"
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
                    {getStatusBadge(req.status)}
                    <span className="text-xs text-slate-400 dark:text-slate-500 ml-auto sm:ml-0">
                      {new Date(req.created_at).toLocaleString('id-ID', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </span>
                  </div>

                  <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2 break-words [overflow-wrap:anywhere]">
                    <Package className="w-5 h-5 text-blue-500 shrink-0" />
                    <span className="min-w-0">{req.spare_parts?.name || 'Maintenance / Tanpa Part'}</span>
                  </h3>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
                    <div className="flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                      <span>
                        Jumlah:{' '}
                        <b className="text-blue-600 dark:text-blue-400 tabular-nums">
                          {req.quantity} {req.spare_parts?.unit || 'Pcs'}
                        </b>
                      </span>
                    </div>

                    {(req.machine_line || req.machine_name) && (
                      <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                        <Settings2 className="w-4 h-4 text-amber-500 shrink-0" />
                        <span>
                          Unit: <b>{req.machine_line || 'Line -'}</b> ({req.machine_name || 'Umum'})
                        </span>
                      </div>
                    )}
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/70 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 break-words [overflow-wrap:anywhere]">
                    <b>Alasan:</b> &quot;{cleanNotes || 'Tanpa alasan.'}&quot;
                  </p>
                </div>

                {proofUrl ? (
                  <a
                    href={proofUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="relative group w-20 h-20 bg-slate-100 dark:bg-slate-800 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 shrink-0 flex items-center justify-center p-0.5 self-start sm:self-center"
                    title="Klik untuk melihat foto bukti"
                  >
                    <img
                      src={proofUrl}
                      alt="Bukti Request"
                      className="max-w-full max-h-full object-contain group-hover:scale-105 transition"
                    />
                  </a>
                ) : (
                  <div className="w-20 h-20 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 text-[10px] shrink-0 self-start sm:self-center">
                    <ImageIcon className="w-5 h-5 mb-1 text-slate-300 dark:text-slate-600" />
                    Tanpa Foto
                  </div>
                )}
              </div>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}