import { createClient } from '@supabase/supabase-js';
import type { NextRequest } from 'next/server';

interface CreateUserBody {
  username?: string;
  fullName?: string;
  password?: string;
  role?: 'TEKNISI' | 'ADMIN';
}

interface DeleteUserBody {
  userId?: string;
}

async function authorizeAdmin(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return {
      errorResponse: Response.json(
        {
          error:
            'Konfigurasi server belum lengkap: SUPABASE_SERVICE_ROLE_KEY belum diatur di environment server.',
        },
        { status: 500 }
      ),
    };
  }

  const authHeader = request.headers.get('authorization') || '';
  const accessToken = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : '';

  if (!accessToken) {
    return {
      errorResponse: Response.json(
        { error: 'Sesi login tidak ditemukan. Silakan login kembali.' },
        { status: 401 }
      ),
    };
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  const { data: callerAuth, error: callerAuthError } =
    await supabaseAdmin.auth.getUser(accessToken);

  if (callerAuthError || !callerAuth.user) {
    return {
      errorResponse: Response.json(
        { error: 'Sesi login tidak valid atau sudah kedaluwarsa.' },
        { status: 401 }
      ),
    };
  }

  const { data: callerProfile, error: callerProfileError } = await supabaseAdmin
    .from('users')
    .select('role')
    .eq('id', callerAuth.user.id)
    .maybeSingle();

  if (callerProfileError || callerProfile?.role !== 'ADMIN') {
    return {
      errorResponse: Response.json(
        { error: 'Akses ditolak! Hanya Admin yang dapat mengelola pengguna.' },
        { status: 403 }
      ),
    };
  }

  return {
    supabaseAdmin,
    callerId: callerAuth.user.id,
  };
}

export async function GET(request: NextRequest) {
  const auth = await authorizeAdmin(request);
  if ('errorResponse' in auth) return auth.errorResponse;

  const { supabaseAdmin } = auth;

  const { data, error } = await supabaseAdmin
    .from('users')
    .select('id, username, full_name, email, role')
    .order('role', { ascending: true })
    .order('full_name', { ascending: true });

  if (error) {
    return Response.json(
      { error: `Gagal memuat daftar pengguna: ${error.message}` },
      { status: 500 }
    );
  }

  return Response.json({ users: data || [] }, { status: 200 });
}

export async function POST(request: NextRequest) {
  const auth = await authorizeAdmin(request);
  if ('errorResponse' in auth) return auth.errorResponse;

  const { supabaseAdmin } = auth;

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

export async function DELETE(request: NextRequest) {
  const auth = await authorizeAdmin(request);
  if ('errorResponse' in auth) return auth.errorResponse;

  const { supabaseAdmin, callerId } = auth;

  let userId = request.nextUrl.searchParams.get('id') || '';
  if (!userId) {
    try {
      const body = (await request.json()) as DeleteUserBody;
      userId = (body.userId || '').trim();
    } catch {
      // Ignore empty body
    }
  }

  if (!userId) {
    return Response.json({ error: 'ID pengguna wajib disertakan.' }, { status: 400 });
  }

  if (userId === callerId) {
    return Response.json(
      { error: 'Anda tidak dapat menghapus akun Anda sendiri yang sedang login.' },
      { status: 400 }
    );
  }

  // Hapus profil di public.users terlebih dahulu untuk mendeteksi relasi foreign key
  const { error: profileDeleteError } = await supabaseAdmin
    .from('users')
    .delete()
    .eq('id', userId);

  if (profileDeleteError) {
    if (
      profileDeleteError.code === '23503' ||
      profileDeleteError.message.toLowerCase().includes('foreign key')
    ) {
      return Response.json(
        {
          error:
            'Pengguna ini tidak dapat dihapus karena masih tercatat di riwayat request, audit log stok, atau pesan diskusi.',
        },
        { status: 409 }
      );
    }
    return Response.json(
      { error: `Gagal menghapus profil pengguna: ${profileDeleteError.message}` },
      { status: 500 }
    );
  }

  // Hapus akun dari Supabase Auth
  const { error: authDeleteError } = await supabaseAdmin.auth.admin.deleteUser(userId);
  if (authDeleteError && !authDeleteError.message.toLowerCase().includes('not found')) {
    return Response.json(
      { error: `Profil terhapus, namun gagal menghapus akun Auth: ${authDeleteError.message}` },
      { status: 500 }
    );
  }

  return Response.json({ deletedId: userId }, { status: 200 });
}

interface ResetPasswordBody {
  userId?: string;
  newPassword?: string;
}

export async function PATCH(request: NextRequest) {
  const auth = await authorizeAdmin(request);
  if ('errorResponse' in auth) return auth.errorResponse;

  const { supabaseAdmin } = auth;

  let body: ResetPasswordBody;
  try {
    body = (await request.json()) as ResetPasswordBody;
  } catch {
    return Response.json({ error: 'Format request tidak valid.' }, { status: 400 });
  }

  const userId = (body.userId || '').trim();
  const newPassword = (body.newPassword || '').trim();

  if (!userId) {
    return Response.json({ error: 'ID pengguna wajib disertakan.' }, { status: 400 });
  }
  if (newPassword.length < 6) {
    return Response.json({ error: 'Password baru minimal 6 karakter.' }, { status: 400 });
  }

  const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(userId, {
    password: newPassword,
  });

  if (updateError) {
    return Response.json(
      { error: `Gagal mengganti password: ${updateError.message}` },
      { status: 400 }
    );
  }

  return Response.json({ updatedId: userId }, { status: 200 });
}
