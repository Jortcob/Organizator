// Edge Function: elimina la cuenta del usuario autenticado y todos sus datos.
// Despliegue: supabase functions deploy delete-account
// SUPABASE_URL, SUPABASE_ANON_KEY y SUPABASE_SERVICE_ROLE_KEY los inyecta Supabase
// automáticamente en el servidor; la service_role nunca llega al cliente.
import { createClient } from 'npm:@supabase/supabase-js@2';

const ALLOWED_ORIGIN = Deno.env.get('ALLOWED_ORIGIN') ?? '*';
const corsHeaders = {
  'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

// Tablas con user_id (las hijas — series, ingestas — caen por ON DELETE CASCADE).
const USER_TABLES: Array<[string, string]> = [
  ['jornadas_trabajo', 'user_id'],
  ['transacciones_economicas', 'user_id'],
  ['entrenamientos', 'user_id'],
  ['registros_diarios', 'user_id'],
  ['alimentos', 'user_id'],
  ['citas', 'user_id'],
  ['ejercicios_usuario', 'user_id'],
  ['rutinas', 'user_id'],
  ['perfiles', 'id'],
];

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Método no permitido.' }, 405);

  const authHeader = req.headers.get('Authorization') ?? '';
  const token = authHeader.replace(/^Bearer\s+/i, '');
  if (!token) return json({ error: 'No autenticado.' }, 401);

  const url = Deno.env.get('SUPABASE_URL')!;
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // 1. Validar el JWT: el id sale SIEMPRE del token, nunca del cuerpo de la petición.
  const { data: userData, error: userError } = await admin.auth.getUser(token);
  const userId = userData?.user?.id;
  if (userError || !userId) return json({ error: 'Sesión no válida.' }, 401);

  try {
    // 2. Fotos de progreso (bucket privado, carpeta <user_id>/).
    const { data: files } = await admin.storage.from('progreso').list(userId, { limit: 1000 });
    if (files?.length) {
      await admin.storage.from('progreso').remove(files.map((f) => `${userId}/${f.name}`));
    }

    // 3. Datos públicos (defensa en profundidad: ya existe ON DELETE CASCADE).
    for (const [table, column] of USER_TABLES) {
      const { error } = await admin.from(table).delete().eq(column, userId);
      if (error) throw new Error(`${table}: ${error.message}`);
    }

    // 4. Usuario de auth.
    const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
    if (deleteError) throw deleteError;

    return json({ ok: true });
  } catch (error) {
    console.error('delete-account failed', userId, error); // el detalle queda en los logs del servidor
    return json({ error: 'No se pudo eliminar la cuenta. Inténtalo de nuevo.' }, 500);
  }
});
