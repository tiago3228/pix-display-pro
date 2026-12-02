-- Configuração de frete compartilhada por loja, usada pelas categorias Premium de moda.
-- Esta migration deve ser revisada e aplicada manualmente; não é executada pelo código da aplicação.
CREATE TABLE IF NOT EXISTS public.store_delivery_settings (
  store_id uuid PRIMARY KEY REFERENCES public.stores(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  origin_cep text NOT NULL DEFAULT '',
  radius_km numeric(8, 2) NOT NULL DEFAULT 5 CHECK (radius_km > 0),
  delivery_fee numeric(10, 2) NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Endereço de origem e parâmetros internos nunca são lidos diretamente pelo navegador.
-- A aplicação acessa a tabela somente por endpoints server-side que validam proprietário e PRO.
ALTER TABLE public.store_delivery_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.store_delivery_settings FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.store_delivery_settings TO service_role;
