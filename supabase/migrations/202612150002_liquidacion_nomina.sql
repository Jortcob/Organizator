-- Trazabilidad del cobro de nómina: permite revertir las jornadas a 'Generado' al borrar el ingreso
alter table public.transacciones_economicas add column if not exists es_liquidacion boolean not null default false;
alter table public.transacciones_economicas add column if not exists liquidacion_previa date;
alter table public.transacciones_economicas add column if not exists liquidacion_hasta date;
