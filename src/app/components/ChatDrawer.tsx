'use client';

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { supabase } from '@/app/lib/supabase';
import { showToast } from '@/app/lib/toast';
import type { SparePart } from '@/types/gudang';
import {
  Send,
  X,
  MessageSquare,
  Loader2,
  Package,
  Tag,
  Search,
  MapPin,
  ExternalLink,
} from 'lucide-react';

interface ChatSender {
  id?: string;
  full_name: string;
  username: string;
  role: string;
}

interface ChatMessage {
  id: number;
  sender_id: string;
  message: string;
  created_at: string;
  sender: ChatSender | null;
}

interface ChatDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: { id: string; name?: string; role?: string } | null;
  spareParts?: SparePart[];
  onSelectPart?: (part: SparePart) => void;
}

const PART_TAG_REGEX = /^\[\[PART:([^\]]+)\]\]\s*/;

function parseTaggedMessage(raw: string): { partId: string | null; text: string } {
  const match = raw.match(PART_TAG_REGEX);
  if (!match) {
    return { partId: null, text: raw };
  }
  return {
    partId: match[1].trim(),
    text: raw.slice(match[0].length),
  };
}

export default function ChatDrawer({
  isOpen,
  onClose,
  currentUser,
  spareParts: externalParts,
  onSelectPart,
}: ChatDrawerProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);

  // Spare part tagging state
  const [catalogParts, setCatalogParts] = useState<SparePart[]>([]);
  const [taggedPart, setTaggedPart] = useState<SparePart | null>(null);
  const [isPartPickerOpen, setIsPartPickerOpen] = useState(false);
  const [partSearch, setPartSearch] = useState('');

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const partsList = useMemo(
    () => (externalParts && externalParts.length > 0 ? externalParts : catalogParts),
    [externalParts, catalogParts]
  );

  const partsById = useMemo(() => {
    const map = new Map<string, SparePart>();
    for (const part of partsList) {
      map.set(part.id, part);
    }
    return map;
  }, [partsList]);

  const filteredParts = useMemo(() => {
    const q = partSearch.toLowerCase().trim();
    if (!q) return partsList.slice(0, 30);
    return partsList
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.part_number?.toLowerCase().includes(q) ||
          p.sku?.toLowerCase().includes(q) ||
          p.rack_location?.toLowerCase().includes(q) ||
          p.aliases?.some((a) => a.toLowerCase().includes(q))
      )
      .slice(0, 30);
  }, [partsList, partSearch]);

  // 1. Fetch Seluruh Pesan Diskusi
  const fetchMessages = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('chat_messages')
      .select(`
        id,
        sender_id,
        message,
        created_at,
        sender:users!sender_id (full_name, username, role)
      `)
      .order('created_at', { ascending: true });

    if (!error && data) {
      setMessages(data as unknown as ChatMessage[]);
    }
    setLoading(false);
  }, []);

  // Fetch catalog jika tidak dikirim via props
  useEffect(() => {
    if (!isOpen || (externalParts && externalParts.length > 0)) return;
    const fetchParts = async () => {
      const { data } = await supabase
        .from('spare_parts')
        .select('*')
        .order('name', { ascending: true });
      if (data) setCatalogParts(data as SparePart[]);
    };
    fetchParts();
  }, [isOpen, externalParts]);

  // 2. Realtime Subscription & Load Initial Data
  useEffect(() => {
    if (!isOpen) return;

    fetchMessages();

    const channel = supabase
      .channel('chat_realtime_room')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'chat_messages' },
        async (payload) => {
          const { data: senderData } = await supabase
            .from('users')
            .select('full_name, username, role')
            .eq('id', payload.new.sender_id)
            .single();

          const newMsg: ChatMessage = {
            id: payload.new.id,
            sender_id: payload.new.sender_id,
            message: payload.new.message,
            created_at: payload.new.created_at,
            sender: senderData || null,
          };

          setMessages((prev) => {
            if (prev.some((m) => m.id === newMsg.id)) return prev;
            return [...prev, newMsg];
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [isOpen, fetchMessages]);

  // 3. Auto Scroll ke Pesan Terbawah
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  // Deteksi ketikan '@' untuk memunculkan picker tag barang
  const handleInputChange = (val: string) => {
    setNewMessage(val);
    const atMatch = val.match(/(?:^|\s)@([^\s]*)$/);
    if (atMatch && !taggedPart) {
      setIsPartPickerOpen(true);
      setPartSearch(atMatch[1]);
    }
  };

  const handlePickPart = (part: SparePart) => {
    setTaggedPart(part);
    setIsPartPickerOpen(false);
    setPartSearch('');
    // Bersihkan trigger "@kata" di akhir input jika ada
    setNewMessage((prev) => prev.replace(/(?:^|\s)@[^\s]*$/, '').trimStart());
    inputRef.current?.focus();
  };

  // 4. Handler Kirim Pesan
  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!newMessage.trim() && !taggedPart) || !currentUser) return;

    const cleanText = newMessage.trim();
    const payloadText = taggedPart
      ? `[[PART:${taggedPart.id}]]${cleanText ? ` ${cleanText}` : ''}`
      : cleanText;

    setSending(true);

    try {
      const { error } = await supabase.from('chat_messages').insert([
        {
          sender_id: currentUser.id,
          message: payloadText,
        },
      ]);

      if (error) throw error;
      setNewMessage('');
      setTaggedPart(null);
      setIsPartPickerOpen(false);
      setPartSearch('');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal mengirim pesan.';
      showToast(msg, 'error');
    } finally {
      setSending(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white dark:bg-slate-900 border-l border-slate-200/80 dark:border-slate-800 w-full max-w-md h-full shadow-2xl flex flex-col justify-between animate-in slide-in-from-right duration-200">
        {/* HEADER CHAT */}
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/80 dark:bg-slate-900 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-blue-100 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 rounded-xl">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-base">Diskusi Tim Gudang</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ketik <b className="font-mono">@</b> atau klik ikon tag untuk menandai barang
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-xl text-slate-500 dark:text-slate-400 transition"
            title="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* DAFTAR PESAN */}
        <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-slate-50/60 dark:bg-slate-950/60">
          {loading && messages.length === 0 ? (
            <div className="flex items-center justify-center h-full text-slate-400 text-xs gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-blue-600 dark:text-blue-400" /> Memuat obrolan...
            </div>
          ) : messages.length === 0 ? (
            <div className="text-center py-12 text-slate-400 dark:text-slate-500 text-xs">
              Belum ada pesan. Mulai diskusikan atau tag barang katalog di sini!
            </div>
          ) : (
            messages.map((msg) => {
              const isMe = msg.sender_id === currentUser?.id;
              const { partId, text } = parseTaggedMessage(msg.message);
              const referencedPart = partId ? partsById.get(partId) || null : null;

              return (
                <div key={msg.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                  <span className="text-[10px] text-slate-400 dark:text-slate-500 mb-1 px-1">
                    {msg.sender?.full_name || 'Pengguna'} ({msg.sender?.role || 'TEKNISI'})
                  </span>
                  <div
                    className={`max-w-[85%] p-3 rounded-2xl text-xs leading-relaxed shadow-xs space-y-2 ${
                      isMe
                        ? 'bg-blue-600 text-white rounded-br-none'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-bl-none'
                    }`}
                  >
                    {partId && (
                      referencedPart ? (
                        <button
                          type="button"
                          onClick={() => onSelectPart?.(referencedPart)}
                          className={`w-full text-left flex items-center gap-2.5 p-2 rounded-xl border transition ${
                            isMe
                              ? 'bg-blue-700/60 hover:bg-blue-700 border-blue-400/40 text-white'
                              : 'bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100'
                          }`}
                          title="Klik untuk melihat detail barang"
                        >
                          <div className="w-11 h-11 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700 shrink-0 flex items-center justify-center overflow-hidden p-0.5">
                            {referencedPart.image_url ? (
                              <img
                                src={referencedPart.image_url}
                                alt={referencedPart.name}
                                className="max-w-full max-h-full object-contain"
                              />
                            ) : (
                              <Package className="w-5 h-5 text-slate-400" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-bold text-[11px] truncate block">
                                {referencedPart.name}
                              </span>
                              <ExternalLink className="w-3 h-3 shrink-0 opacity-70" />
                            </div>
                            <p className={`text-[10px] font-mono truncate ${isMe ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'}`}>
                              PN: {referencedPart.part_number || '-'} • Stok: {referencedPart.stock} {referencedPart.unit}
                            </p>
                            <p className={`text-[10px] flex items-center gap-1 truncate ${isMe ? 'text-blue-100/90' : 'text-slate-400 dark:text-slate-500'}`}>
                              <MapPin className="w-2.5 h-2.5 shrink-0" />
                              Rak: {referencedPart.rack_location || '-'}
                            </p>
                          </div>
                        </button>
                      ) : (
                        <div
                          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[10px] font-semibold ${
                            isMe
                              ? 'bg-blue-700/60 text-blue-100'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          <Package className="w-3.5 h-3.5 shrink-0" />
                          <span>Barang katalog (sudah dihapus / tidak ditemukan)</span>
                        </div>
                      )
                    )}

                    {text && <p className="whitespace-pre-wrap break-words">{text}</p>}
                  </div>
                  <span className="text-[9px] text-slate-400 dark:text-slate-500 mt-0.5 px-1">
                    {new Date(msg.created_at).toLocaleTimeString('id-ID', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* POPOVER PILIH BARANG UNTUK DI-TAG */}
        {isPartPickerOpen && (
          <div className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2 shadow-lg">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                Tag Spare Part dari Katalog
              </span>
              <button
                type="button"
                onClick={() => {
                  setIsPartPickerOpen(false);
                  setPartSearch('');
                }}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={partSearch}
                onChange={(e) => setPartSearch(e.target.value)}
                placeholder="Cari nama part, PN, SKU, atau rak..."
                className="w-full pl-8 pr-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500"
                autoFocus
              />
            </div>

            <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200/70 dark:border-slate-800 rounded-xl">
              {filteredParts.length === 0 ? (
                <div className="p-4 text-center text-[11px] text-slate-400">
                  Tidak ada barang yang cocok.
                </div>
              ) : (
                filteredParts.map((part) => (
                  <button
                    key={part.id}
                    type="button"
                    onClick={() => handlePickPart(part)}
                    className="w-full text-left p-2.5 flex items-center gap-2.5 hover:bg-blue-50/70 dark:hover:bg-slate-800 transition"
                  >
                    <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 shrink-0 flex items-center justify-center overflow-hidden p-0.5">
                      {part.image_url ? (
                        <img src={part.image_url} alt={part.name} className="max-w-full max-h-full object-contain" />
                      ) : (
                        <Package className="w-4 h-4 text-slate-400" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                        {part.name}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 font-mono truncate">
                        PN: {part.part_number || '-'} • Rak: {part.rack_location || '-'}
                      </p>
                    </div>
                    <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 shrink-0 tabular-nums">
                      {part.stock} {part.unit}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {/* PREVIEW BARANG YANG SEDANG DI-TAG */}
        {taggedPart && (
          <div className="px-3 pt-2.5 pb-1 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-blue-50 dark:bg-blue-500/15 border border-blue-200/80 dark:border-blue-500/30">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-white dark:bg-slate-900 border border-blue-200/70 dark:border-slate-700 shrink-0 flex items-center justify-center overflow-hidden p-0.5">
                  {taggedPart.image_url ? (
                    <img src={taggedPart.image_url} alt={taggedPart.name} className="max-w-full max-h-full object-contain" />
                  ) : (
                    <Package className="w-4 h-4 text-blue-500" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-blue-900 dark:text-blue-300 truncate">
                    {taggedPart.name}
                  </p>
                  <p className="text-[10px] text-blue-700/80 dark:text-blue-400 font-mono truncate">
                    PN: {taggedPart.part_number || '-'} • Stok: {taggedPart.stock} {taggedPart.unit}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTaggedPart(null)}
                className="p-1 rounded-lg text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-500/20 shrink-0"
                title="Hapus tag barang"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* INPUT PESAN */}
        <form
          onSubmit={handleSend}
          className="p-3 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2 shrink-0"
        >
          <button
            type="button"
            onClick={() => {
              setIsPartPickerOpen((prev) => !prev);
              setPartSearch('');
            }}
            disabled={!currentUser || sending}
            className={`p-2.5 rounded-xl border transition shrink-0 disabled:opacity-50 ${
              isPartPickerOpen || taggedPart
                ? 'bg-blue-50 dark:bg-blue-500/15 border-blue-300 dark:border-blue-500/40 text-blue-600 dark:text-blue-400'
                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
            title="Tag Spare Part dari Katalog"
          >
            <Tag className="w-4 h-4" />
          </button>

          <input
            ref={inputRef}
            type="text"
            value={newMessage}
            onChange={(e) => handleInputChange(e.target.value)}
            placeholder={
              currentUser
                ? taggedPart
                  ? 'Tulis pertanyaan tentang barang ini...'
                  : 'Tulis pesan atau ketik @ untuk tag barang...'
                : 'Login untuk mengirim pesan'
            }
            disabled={!currentUser || sending}
            className="flex-1 px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-blue-500 transition disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!currentUser || (!newMessage.trim() && !taggedPart) || sending}
            className="p-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl transition shadow-md shadow-blue-600/20 disabled:opacity-50 shrink-0"
          >
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </button>
        </form>
      </div>
    </div>
  );
}