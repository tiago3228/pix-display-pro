# Mercado Pago Marketplace para vitrines Premium de moda

## Escopo

Esta implementação candidata habilita pagamento com cartão somente quando a loja tem acesso Premium/PRO e a categoria real é exatamente uma das seguintes, usando `isFashionStoreCategory` no servidor:

- `Roupas`
- `Roupas Esportivas`
- `Roupas de Treino / Academia`

Lojas Básicas, Informática, Pizzaria, Cafeteria, Marmitaria, Joias e demais categorias não entram no gate. O token global existente do Vitrini continua separado e não é usado para receber vendas dos lojistas.

## Fluxo implementado

1. O proprietário inicia a conexão no painel.
2. O backend confirma a propriedade da loja, acesso Premium e categoria exata.
3. É criado um `state` aleatório, com hash armazenado, expiração de 10 minutos e uso único.
4. O proprietário é redirecionado ao OAuth oficial do Mercado Pago.
5. O callback valida o hash, expiração, consumo anterior, loja, proprietário e elegibilidade antes de trocar o `code`.
6. Access Token e Refresh Token são criptografados no backend com AES-256-GCM. Nenhum segredo é enviado ao navegador, `get_public_store` ou log.
7. O checkout público consulta apenas `enabled: boolean`; não recebe credenciais nem metadados privados.
8. O pedido de cartão usa `payment_declared=false`, `payment_method=mercadopago_card` e `payment_status=pending`. O navegador é redirecionado ao Checkout Pro.
9. O webhook recebe `store_id` na URL da preferência, busca o pagamento com o token OAuth daquela loja, valida referência externa, loja, valor e moeda e aplica transição idempotente.
10. Redirect aprovado não marca pedido como pago. A confirmação vem somente da reconciliação server-side.

## Arquivos

- `src/lib/mercadopago-marketplace.server.ts`: OAuth, criptografia, refresh, preferência e pagamento do vendedor.
- `src/lib/mercadopago-marketplace.functions.ts`: conexão administrativa, callback, disponibilidade pública e isolamento por loja.
- `src/routes/api/public/webhooks/mercadopago.ts`: callback OAuth GET e webhook POST, preservando assinatura PRO/Pix; o callback foi consolidado nesta rota registrada.
- `src/lib/storefront.functions.ts`: gate server-side e retorno ao Checkout Pro.
- `src/routes/loja.$slug.tsx`: opção pública de cartão; Pix, comprovante, WhatsApp e parcelamento informal continuam disponíveis.
- `src/routes/_authenticated/minha-loja.tsx`: conectar, consultar e desconectar a conta.
- `supabase/migrations/20261207120000_marketplace_card_payments.sql`: migration aditiva para revisão; não executada.
- `src/lib/mercadopago-marketplace.test.ts`: testes locais sem rede.

## Variáveis de ambiente (somente nomes)

- `MERCADOPAGO_MARKETPLACE_CLIENT_ID`
- `MERCADOPAGO_MARKETPLACE_CLIENT_SECRET`
- `MERCADOPAGO_MARKETPLACE_ENCRYPTION_KEY`
- `MERCADOPAGO_MARKETPLACE_REDIRECT_URI`
- `MERCADOPAGO_MARKETPLACE_ENABLED`
- `MERCADOPAGO_MARKETPLACE_RPC_VERIFIED`
- `MERCADOPAGO_WEBHOOK_SECRET` ou `MERCADOPAGO_PROD_WEBHOOK_SECRET`
- `APP_BASE_URL`

A configuração Marketplace, redirect URI, webhook assinado e split 1:1 devem ser configurados no painel do Mercado Pago. Nenhum valor secreto foi lido ou impresso.

## Bloqueio de ativação

O código exige simultaneamente:

- `MERCADOPAGO_MARKETPLACE_ENABLED=true`
- `MERCADOPAGO_MARKETPLACE_RPC_VERIFIED=true`

Sem ambas, o botão público permanece oculto e a conexão administrativa não começa. Isso impede que o checkout dependa silenciosamente de uma RPC ausente ou incompatível.

## Migration e RPC

A migration é aditiva e preserva pedidos antigos. Ela adiciona estados financeiros, conexão OAuth, estados OAuth, checkouts e eventos separados. Não foi executada.

A RPC `create_storefront_order_atomic` não está validada contra o Supabase. Antes de habilitar, é obrigatório atualizar/revisar seu contrato para aceitar `mercadopago_card`, `payment_status=pending`, idempotência, reserva de estoque, expiração/cancelamento e liberação idempotente. Também é necessário validar grants, RLS, triggers e colunas em staging.

A criação do pedido e a chamada externa ao Mercado Pago não são uma transação distribuída. O rollout precisa de reconciliação e compensação para falhas entre as etapas. A liberação de estoque em expiração/cancelamento deve ser implementada na RPC/job validada em staging antes da produção.

## Testes e limitações

Foi criado teste local para categoria/Premium exatos, state OAuth, expiração, hash e bloqueio de ativação. Deve ser executado com o runner do projeto. Não foram feitos testes de rede, Supabase, Mercado Pago ou produção.

Não houve acesso ao Supabase ou produção, execução de SQL/migration, deploy, commit ou push. A implementação permanece candidata para revisão local.
