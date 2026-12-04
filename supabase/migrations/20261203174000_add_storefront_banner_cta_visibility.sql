-- Controle independente para exibir o CTA dos banners.
-- O padrão false mantém o botão oculto sem apagar o rótulo ou o destino já cadastrados.
ALTER TABLE public.storefront_banners
  ADD COLUMN IF NOT EXISTS cta_visible boolean NOT NULL DEFAULT false;
