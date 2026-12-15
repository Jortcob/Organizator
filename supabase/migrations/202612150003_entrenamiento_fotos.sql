-- Foto de progreso vinculada a cada entrenamiento
alter table public.entrenamientos add column if not exists foto_path text;

-- Bucket privado para fotos de progreso (ruta: <user_id>/<archivo>)
insert into storage.buckets (id, name, public)
values ('progreso', 'progreso', false)
on conflict (id) do nothing;

create policy "users read own progress photos" on storage.objects for select to authenticated
  using (bucket_id = 'progreso' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "users upload own progress photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'progreso' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "users delete own progress photos" on storage.objects for delete to authenticated
  using (bucket_id = 'progreso' and (storage.foldername(name))[1] = auth.uid()::text);
