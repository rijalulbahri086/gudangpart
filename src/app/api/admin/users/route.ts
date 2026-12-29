import { createClient } from '@supabase/supabase-js';
import type { NextRequest } from 'next/server';

interface CreateUserBody {
  username?: string;
  fullName?: string;
  password?: string;
  role?: 'TEKNISI' | 'ADMIN';
}

export async function POST(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return Response.json(
      {
        error:
          'Konfigurasi server belum lengkap: SUPABASE_SERVICE_ROLE_KEY belum diatur di environment server.',
      },
      { status: 500 }
    );
  }

  const authHeader = request.headers.get('authorization') || '';
  const accessToken = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : '';

  if (!accessToken) {
    return Response.json(
      { error: 'Sesi login tidak ditemukan. Silakan login kembali.' },
      { status: 401 }
    );
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  // 1. Verifikasi token dan pastikan pemanggil adalah ADMIN
  const { data: callerAuth, error: callerAuthError } =
    await supabaseAdmin.auth.getUser(accessToken);

  if (callerAuthError || !callerAuth.user) {
    return Response.json(
      { error: 'Sesi login tidak valid atau sudah kedaluwarsa.' },
      { status: 401 }
    );
  }

  const { data: callerProfile, error: callerProfileError } = await supabaseAdmin
    .from('users')
    .select('role')
    .eq('id', callerAuth.user.id)
    .maybeSingle();

  if (callerProfileError || callerProfile?.role !== 'ADMIN') {
    return Response.json(
      { error: 'Akses ditolak! Hanya Admin yang dapat menambahkan pengguna baru.' },
      { status: 403 }
    );
  }

  // 2. Validasi payload
  let body: CreateUserBody;
  try {
    body = (await request.json()) as CreateUserBody;
  } catch {
    return Response.json({ error: 'Format request tidak valid.' }, { status: 400 });
  }

  const cleanUsername = (body.username || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '');
  const cleanFullName = (body.fullName || '').trim();
  const password = body.password || '';
  const role: 'TEKNISI' | 'ADMIN' = body.role === 'ADMIN' ? 'ADMIN' : 'TEKNISI';

  if (!cleanUsername) {
    return Response.json({ error: 'Username tidak boleh kosong.' }, { status: 400 });
  }
  if (!cleanFullName) {
    return Response.json({ error: 'Nama lengkap tidak boleh kosong.' }, { status: 400 });
  }
  if (password.length < 6) {
    return Response.json({ error: 'Password minimal 6 karakter.' }, { status: 400 });
  }

  const autoEmail = `${cleanUsername}@gudangpart.com`;

  // 3. Cek ketersediaan username di public.users
  const { data: existingUser } = await supabaseAdmin
    .from('users')
    .select('id')
    .eq('username', cleanUsername)
    .maybeSingle();

  if (existingUser) {
    return Response.json(
      { error: 'Username sudah digunakan! Gunakan username lain.' },
      { status: 409 }
    );
  }

  // 4. Buat user via Admin API agar tidak mengganti sesi Admin yang sedang aktif
  const { data: createdAuth, error: createError } =
    await supabaseAdmin.auth.admin.createUser({
      email: autoEmail,
      password,
      email_confirm: true,
      user_metadata: {
        username: cleanUsername,
        full_name: cleanFullName,
        role,
      },
    });

  if (createError || !createdAuth.user) {
    return Response.json(
      { error: createError?.message || 'Gagal membuat akun pengguna di Supabase Auth.' },
      { status: 400 }
    );
  }

  // 5. Simpan profil ke public.users
  const { error: profileError } = await supabaseAdmin.from('users').upsert([
    {
      id: createdAuth.user.id,
      username: cleanUsername,
      full_name: cleanFullName,
      role,
      email: autoEmail,
    },
  ]);

  if (profileError) {
    // Rollback auth user jika gagal insert profil agar data tetap konsisten
    await supabaseAdmin.auth.admin.deleteUser(createdAuth.user.id);
    return Response.json(
      { error: `Gagal menyimpan profil pengguna: ${profileError.message}` },
      { status: 500 }
    );
  }

  return Response.json(
    {
      user: {
        id: createdAuth.user.id,
        username: cleanUsername,
        full_name: cleanFullName,
        role,
        email: autoEmail,
      },
    },
    { status: 201 }
  );
}
