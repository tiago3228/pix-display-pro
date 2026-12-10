-- Permite marcar um produto como esgotado sem alterar estoque ou disponibilidade cadastrados.
-- O valor padrão preserva o comportamento de todos os produtos já existentes.
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS manual_sold_out boolean NOT NULL DEFAULT false;
