-- Auditoría RLS: las políticas (auth.uid() = user_id / id) ya están en la migración inicial
-- para SELECT/INSERT/UPDATE/DELETE (FOR ALL) y como RESTRICTIVE. Esta migración añade una
-- red de seguridad: activa RLS en cualquier tabla pública que lo tuviera desactivado y
-- quita permisos al rol anónimo.
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
    execute format('revoke all on public.%I from anon', t.tablename);
  end loop;
end $$;

-- Verificación (debe devolver 0 filas):
-- select tablename from pg_tables where schemaname='public' and not rowsecurity;
