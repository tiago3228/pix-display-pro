-- Atributos opcionais por produto para facilitar o cadastro de vestuário.
-- A coluna brand e original_price já existem e são reutilizadas pelo formulário.
-- Esta migration é entregue para validação no Lovable; não foi executada.
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS clothing_model text,
  ADD COLUMN IF NOT EXISTS clothing_collection text,
  ADD COLUMN IF NOT EXISTS is_customized boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.products.clothing_model IS
  'Modelo opcional informado pelo proprietário para produtos de vestuário.';
COMMENT ON COLUMN public.products.clothing_collection IS
  'Coleção opcional informada pelo proprietário para produtos de vestuário.';
COMMENT ON COLUMN public.products.is_customized IS
  'Indica que o produto pode ser personalizado sob encomenda.';
