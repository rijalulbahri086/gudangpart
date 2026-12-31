import * as XLSX from 'xlsx';
import { supabase } from '@/app/lib/supabase';

const PAGE_SIZE = 1000;

async function fetchAllRows<T>(
  table: string,
  selectQuery: string,
  orderColumn: string,
  ascending = false
): Promise<T[]> {
  const allRows: T[] = [];
  let from = 0;

  while (true) {
    const to = from + PAGE_SIZE - 1;
    const { data, error } = await supabase
      .from(table)
      .select(selectQuery)
      .order(orderColumn, { ascending })
      .range(from, to);

    if (error) {
      throw new Error(`Gagal mengambil data ${table}: ${error.message}`);
    }

    const batch = (data as unknown as T[]) || [];
    allRows.push(...batch);

    if (batch.length < PAGE_SIZE) {
      break;
    }
    from += PAGE_SIZE;
  }

  return allRows;
}

function formatDateID(iso: string | null | undefined): string {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleString('id-ID', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return iso;
  }
}

function appendSheetWithAutoWidth(
  wb: XLSX.WorkBook,
  rows: Record<string, unknown>[],
  sheetName: string,
  emptyHeaders: string[]
) {
  const ws =
    rows.length > 0
      ? XLSX.utils.json_to_sheet(rows)
      : XLSX.utils.aoa_to_sheet([emptyHeaders]);

  const headers = rows.length > 0 ? Object.keys(rows[0]) : emptyHeaders;
  ws['!cols'] = headers.map((header) => {
    const maxLen = Math.max(
      header.length,
      ...rows.slice(0, 200).map((r) => String(r[header] ?? '').length)
    );
    return { wch: Math.min(Math.max(maxLen + 2, 12), 50) };
  });

  XLSX.utils.book_append_sheet(wb, ws, sheetName);
}

interface SparePartRow {
  sku: string | null;
  part_number: string | null;
  name: string;
  aliases: string[] | null;
  category: string | null;
  area_location: string | null;
  rack_location: string | null;
  machine_target: string | null;
  condition: string | null;
  grade: string | null;
  stock: number;
  min_stock: number;
  unit: string | null;
  image_url: string | null;
}

interface StockLogRow {
  created_at: string;
  type: string;
  quantity: number;
  stock_before: number;
  stock_after: number;
  machine_line: string | null;
  machine_name: string | null;
  spare_parts: { name: string; part_number: string | null; unit: string | null } | null;
  actor: { full_name: string | null; username: string | null } | null;
  stock_requests: {
    notes: string | null;
    proof_image_url: string | null;
    requester: { full_name: string | null; username: string | null } | null;
  } | null;
}

interface StockRequestRow {
  created_at: string;
  status: string;
  type: string;
  quantity: number;
  machine_line: string | null;
  machine_name: string | null;
  notes: string | null;
  proof_image_url: string | null;
  spare_parts: { name: string; part_number: string | null; unit: string | null } | null;
  requester: { full_name: string | null; username: string | null; email: string | null } | null;
}

interface ChatRow {
  created_at: string;
  message: string;
  sender: { full_name: string | null; username: string | null; role: string | null } | null;
}

export interface ExportBackupSummary {
  fileName: string;
  partsCount: number;
  logsCount: number;
  machineHistoryCount: number;
  requestsCount: number;
  chatsCount: number;
}

export async function exportFullBackupExcel(): Promise<ExportBackupSummary> {
  const [parts, logs, requests, chats] = await Promise.all([
    fetchAllRows<SparePartRow>(
      'spare_parts',
      'sku, part_number, name, aliases, category, area_location, rack_location, machine_target, condition, grade, stock, min_stock, unit, image_url',
      'name',
      true
    ),
    fetchAllRows<StockLogRow>(
      'stock_logs',
      `
        created_at,
        type,
        quantity,
        stock_before,
        stock_after,
        machine_line,
        machine_name,
        spare_parts (name, part_number, unit),
        actor:users!actor_id (full_name, username),
        stock_requests (
          notes,
          proof_image_url,
          requester:users!requester_id (full_name, username)
        )
      `,
      'created_at',
      false
    ),
    fetchAllRows<StockRequestRow>(
      'stock_requests',
      `
        created_at,
        status,
        type,
        quantity,
        machine_line,
        machine_name,
        notes,
        proof_image_url,
        spare_parts (name, part_number, unit),
        requester:users!requester_id (full_name, username, email)
      `,
      'created_at',
      false
    ),
    fetchAllRows<ChatRow>(
      'chat_messages',
      `
        created_at,
        message,
        sender:users!sender_id (full_name, username, role)
      `,
      'created_at',
      true
    ),
  ]);

  const wb = XLSX.utils.book_new();

  // 1. Sheet Katalog Spare Part
  const partRows = parts.map((p) => ({
    KODE: p.sku || '',
    'PART NUMBER': p.part_number || '',
    'NAMA MATERIAL': p.name,
    ALIAS: p.aliases?.join(', ') || '',
    KATEGORI: p.category || '',
    AREA: p.area_location || '',
    LOKASI: p.rack_location || '',
    'TARGET MESIN': p.machine_target || '',
    KONDISI: p.condition || '',
    GRADE: p.grade || '',
    AKTUAL: p.stock,
    'MIN STOK': p.min_stock,
    SAT: p.unit || 'Pcs',
    'URL FOTO': p.image_url || '',
  }));
  appendSheetWithAutoWidth(wb, partRows, 'Katalog Spare Part', [
    'KODE',
    'PART NUMBER',
    'NAMA MATERIAL',
    'ALIAS',
    'KATEGORI',
    'AREA',
    'LOKASI',
    'TARGET MESIN',
    'KONDISI',
    'GRADE',
    'AKTUAL',
    'MIN STOK',
    'SAT',
    'URL FOTO',
  ]);

  // 2. Sheet Audit Log Stok
  const logRows = logs.map((l) => ({
    Waktu: formatDateID(l.created_at),
    Tipe: l.type,
    'Nama Barang':
      l.spare_parts?.name ||
      (l.stock_requests?.notes ? l.stock_requests.notes.split('|')[0].trim() : 'Barang Manual'),
    'Part Number': l.spare_parts?.part_number || '-',
    Jumlah: l.quantity,
    Satuan: l.spare_parts?.unit || 'Pcs',
    'Stok Sebelum': l.stock_before,
    'Stok Sesudah': l.stock_after,
    Line: l.machine_line || '-',
    Mesin: l.machine_name || '-',
    Petugas:
      l.stock_requests?.requester?.full_name ||
      l.stock_requests?.requester?.username ||
      l.actor?.full_name ||
      l.actor?.username ||
      'Admin',
    Catatan: l.stock_requests?.notes || '-',
  }));
  appendSheetWithAutoWidth(wb, logRows, 'Audit Log Stok', [
    'Waktu',
    'Tipe',
    'Nama Barang',
    'Part Number',
    'Jumlah',
    'Satuan',
    'Stok Sebelum',
    'Stok Sesudah',
    'Line',
    'Mesin',
    'Petugas',
    'Catatan',
  ]);

  // 3. Sheet Histori Pergantian Mesin
  const machineLogs = logs.filter((l) => l.type === 'KELUAR' && !!l.machine_name);
  const machineRows = machineLogs.map((l) => {
    const notesRaw = l.stock_requests?.notes || '';
    const photoMatch = notesRaw.match(/Foto:\s*(https?:\/\/[^\s]+)/);
    const photoUrl = l.stock_requests?.proof_image_url || (photoMatch ? photoMatch[1] : '');
    return {
      Waktu: formatDateID(l.created_at),
      Line: l.machine_line || '-',
      Mesin: l.machine_name || '-',
      'Part Diganti':
        l.spare_parts?.name || (notesRaw ? notesRaw.split('|')[0].trim() : 'Part Manual'),
      'Part Number': l.spare_parts?.part_number || '-',
      Jumlah: l.quantity,
      Satuan: l.spare_parts?.unit || 'Pcs',
      Teknisi:
        l.actor?.full_name ||
        l.actor?.username ||
        l.stock_requests?.requester?.full_name ||
        '-',
      Keterangan: notesRaw || '-',
      'URL Bukti Foto': photoUrl,
    };
  });
  appendSheetWithAutoWidth(wb, machineRows, 'Pergantian Mesin', [
    'Waktu',
    'Line',
    'Mesin',
    'Part Diganti',
    'Part Number',
    'Jumlah',
    'Satuan',
    'Teknisi',
    'Keterangan',
    'URL Bukti Foto',
  ]);

  // 4. Sheet Semua Request
  const requestRows = requests.map((r) => ({
    Waktu: formatDateID(r.created_at),
    Status: r.status,
    Tipe: r.type,
    'Nama Barang': r.spare_parts?.name || 'Maintenance / Tanpa Part',
    'Part Number': r.spare_parts?.part_number || '-',
    Jumlah: r.quantity,
    Satuan: r.spare_parts?.unit || 'Pcs',
    Pemohon: r.requester?.full_name || r.requester?.username || r.requester?.email || '-',
    Line: r.machine_line || '-',
    Mesin: r.machine_name || '-',
    Catatan: r.notes || '-',
    'URL Bukti Foto': r.proof_image_url || '',
  }));
  appendSheetWithAutoWidth(wb, requestRows, 'Semua Request', [
    'Waktu',
    'Status',
    'Tipe',
    'Nama Barang',
    'Part Number',
    'Jumlah',
    'Satuan',
    'Pemohon',
    'Line',
    'Mesin',
    'Catatan',
    'URL Bukti Foto',
  ]);

  // 5. Sheet Diskusi Tim
  const chatRows = chats.map((c) => ({
    Waktu: formatDateID(c.created_at),
    Pengirim: c.sender?.full_name || c.sender?.username || '-',
    Role: c.sender?.role || '-',
    Pesan: c.message,
  }));
  appendSheetWithAutoWidth(wb, chatRows, 'Diskusi Tim', ['Waktu', 'Pengirim', 'Role', 'Pesan']);

  const today = new Date().toISOString().slice(0, 10);
  const fileName = `Backup_GudangPart_${today}.xlsx`;
  XLSX.writeFile(wb, fileName);

  return {
    fileName,
    partsCount: parts.length,
    logsCount: logs.length,
    machineHistoryCount: machineLogs.length,
    requestsCount: requests.length,
    chatsCount: chats.length,
  };
}
