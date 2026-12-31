'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '@/app/lib/supabase';
import {
  X,
  UserPlus,
  Users,
  Loader2,
  User,
  Lock,
  ShieldCheck,
  Trash2,
  Search,
  RefreshCw,
} from 'lucide-react';

interface ManagedUser {
  id: string;
  username: string | null;
  full_name: string | null;
  email: string | null;
  role: string;
}

interface AddUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export default function AddUserModal({ isOpen, onClose, onSuccess }: AddUserModalProps) {
  const [activeTab, setActiveTab] = useState<'LIST' | 'ADD'>('LIST');

  // Daftar user state
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [loadingList, setLoadingList] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [listError, setListError] = useState('');

  // Form tambah user state
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'TEKNISI' | 'ADMIN'>('TEKNISI');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const resetForm = useCallback(() => {
    setUsername('');
    setFullName('');
    setPassword('');
    setRole('TEKNISI');
    setErrorMsg('');
  }, []);

  const fetchUsers = useCallback(async () => {
    setLoadingList(true);
    setListError('');
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error('Sesi Admin tidak ditemukan. Silakan login kembali.');
      }
      setCurrentUserId(session.user.id);

      const response = await fetch('/api/admin/users', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });

      const result = (await response.json()) as {
        users?: ManagedUser[];
        error?: string;
      };

      if (!response.ok) {
        throw new Error(result.error || 'Gagal memuat daftar pengguna.');
      }

      setUsers(result.users || []);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal memuat daftar pengguna.';
      setListError(msg);
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      setActiveTab('LIST');
      setSearchQuery('');
      fetchUsers();
    } else {
      resetForm();
    }
  }, [isOpen, fetchUsers, resetForm]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.full_name?.toLowerCase().includes(q) ||
        u.username?.toLowerCase().includes(q) ||
        u.email?.toLowerCase().includes(q) ||
        u.role?.toLowerCase().includes(q)
    );
  }, [users, searchQuery]);

  const adminCount = useMemo(
    () => users.filter((u) => u.role === 'ADMIN').length,
    [users]
  );
  const teknisiCount = useMemo(
    () => users.filter((u) => u.role !== 'ADMIN').length,
    [users]
  );

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');

    const cleanUsername = username.trim().toLowerCase().replace(/\s+/g, '');

    try {
      if (!cleanUsername) throw new Error('Username tidak boleh kosong.');
      if (!fullName.trim()) throw new Error('Nama lengkap tidak boleh kosong.');
      if (password.length < 6) throw new Error('Password minimal 6 karakter.');

      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error('Sesi Admin tidak ditemukan. Silakan login kembali.');
      }

      const response = await fetch('/api/admin/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          username: cleanUsername,
          fullName: fullName.trim(),
          password,
          role,
        }),
      });

      const result = (await response.json()) as {
        error?: string;
        user?: { email: string; full_name: string; role: string };
      };

      if (!response.ok) {
        throw new Error(result.error || 'Gagal menambahkan pengguna baru.');
      }

      const createdEmail = result.user?.email || `${cleanUsername}@gudangpart.com`;
      alert(`Pengguna baru "${fullName.trim()}" (${role}) berhasil ditambahkan!\nEmail Login: ${createdEmail}`);

      resetForm();
      if (onSuccess) onSuccess();
      await fetchUsers();
      setActiveTab('LIST');
    } catch (err: unknown) {
      console.error('Error adding user:', err);
      const msg = err instanceof Error ? err.message : 'Gagal menambahkan pengguna baru.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteUser = async (target: ManagedUser) => {
    if (target.id === currentUserId) {
      alert('Anda tidak dapat menghapus akun Anda sendiri.');
      return;
    }

    const displayName = target.full_name || target.username || target.email || 'user ini';
    const confirmed = window.confirm(
      `Yakin ingin menghapus akun "${displayName}" (${target.role})?\nAkun yang dihapus tidak dapat login lagi dan tindakan ini tidak bisa dibatalkan.`
    );
    if (!confirmed) return;

    setDeletingId(target.id);
    setListError('');

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error('Sesi Admin tidak ditemukan. Silakan login kembali.');
      }

      const response = await fetch('/api/admin/users', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ userId: target.id }),
      });

      const result = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(result.error || 'Gagal menghapus pengguna.');
      }

      setUsers((prev) => prev.filter((u) => u.id !== target.id));
      if (onSuccess) onSuccess();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menghapus pengguna.';
      setListError(msg);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 pt-[max(1.5rem,env(safe-area-inset-top))] backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !loading && !deletingId) onClose();
      }}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl max-w-lg w-full shadow-2xl relative flex flex-col max-h-[88vh] overflow-hidden"
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Header Modal */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 rounded-xl">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-base">
                Kelola Pengguna
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Total {users.length} akun ({adminCount} Admin, {teknisiCount} Teknisi)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading || !!deletingId}
            className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 disabled:opacity-50 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3.5 pb-2 shrink-0">
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('LIST')}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition ${
                activeTab === 'LIST'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Daftar User ({users.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ADD')}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition ${
                activeTab === 'ADD'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Tambah Baru</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="px-5 py-3 overflow-y-auto flex-1">
          {activeTab === 'LIST' ? (
            <div className="space-y-3">
              {listError && (
                <div className="p-3 bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 rounded-xl text-xs font-medium">
                  {listError}
                </div>
              )}

              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama, username, atau role..."
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={fetchUsers}
                  disabled={loadingList}
                  className="p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
                  title="Refresh daftar user"
                >
                  <RefreshCw className={`w-4 h-4 ${loadingList ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {loadingList && users.length === 0 ? (
                <div className="py-12 text-center text-slate-400 flex flex-col items-center gap-2">
                  <Loader2 className="w-6 h-6 animate-spin text-blue-600 dark:text-blue-400" />
                  <span className="text-xs">Memuat daftar pengguna...</span>
                </div>
              ) : filteredUsers.length === 0 ? (
                <div className="py-10 text-center text-slate-400 text-xs bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-dashed border-slate-200 dark:border-slate-700">
                  {searchQuery ? 'Tidak ada pengguna yang cocok dengan pencarian.' : 'Belum ada data pengguna.'}
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden">
                  {filteredUsers.map((u) => {
                    const isSelf = u.id === currentUserId;
                    const isUserAdmin = u.role === 'ADMIN';
                    const initials = (u.full_name || u.username || 'U')
                      .split(' ')
                      .map((p) => p[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase();

                    return (
                      <div
                        key={u.id}
                        className="flex items-center justify-between gap-3 p-3 bg-white dark:bg-slate-900 hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 ${
                              isUserAdmin
                                ? 'bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400'
                                : 'bg-blue-100 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400'
                            }`}
                          >
                            {initials}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {u.full_name || u.username || 'Tanpa Nama'}
                              </p>
                              <span
                                className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md uppercase ${
                                  isUserAdmin
                                    ? 'bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {u.role}
                              </span>
                              {isSelf && (
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                                  Anda
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate font-mono">
                              @{u.username || '-'} • {u.email || '-'}
                            </p>
                          </div>
                        </div>

                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => handleDeleteUser(u)}
                            disabled={deletingId === u.id}
                            className="p-2 rounded-xl bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 text-rose-600 dark:text-rose-400 transition disabled:opacity-50 shrink-0"
                            title={`Hapus ${u.full_name || u.username}`}
                          >
                            {deletingId === u.id ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Trash2 className="w-4 h-4" />
                            )}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {errorMsg && (
                <div className="p-3 bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 rounded-xl text-xs font-medium">
                  {errorMsg}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase mb-1">
                  Nama Lengkap
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Masukkan Nama Lengkap"
                    disabled={loading}
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase mb-1">
                  Username
                </label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Username (tanpa spasi)"
                  disabled={loading}
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
                  required
                />
                {username.trim() && (
                  <span className="text-[11px] text-slate-400 mt-1 block">
                    Email otomatis:{' '}
                    <b className="text-slate-600 dark:text-slate-300">
                      {username.trim().toLowerCase().replace(/\s+/g, '')}@gudangpart.com
                    </b>
                  </span>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase mb-1">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    disabled={loading}
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
                    minLength={6}
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase mb-1">
                  Role / Hak Akses
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(['TEKNISI', 'ADMIN'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      disabled={loading}
                      onClick={() => setRole(r)}
                      className={`py-2.5 rounded-xl text-xs font-bold transition border flex items-center justify-center gap-1.5 ${
                        role === r
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                      }`}
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('LIST')}
                  disabled={loading}
                  className="flex-1 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-xl font-semibold text-sm transition disabled:opacity-50"
                >
                  Kembali
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold text-sm transition flex items-center justify-center gap-2 shadow-md shadow-blue-500/20 disabled:opacity-50"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  {loading ? 'Menyimpan...' : 'Simpan User'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}