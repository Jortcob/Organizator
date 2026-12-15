-- Toma de comida asociada a cada ingesta (Desayuno, Aperitivo de mañana, Almuerzo, Merienda, Cena, Otros/Snack)
alter table public.ingestas add column if not exists tipo_comida text not null default 'Otros/Snack';
