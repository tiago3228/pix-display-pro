<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Pizzeria flavor and drink photo controls reuse the authenticated store-assets upload and signing functions, saving durable paths in image_url so temporary URLs are never persisted.

- Pizzeria public builder items (pizza/addon) flow through the normal cart and submitOrder; the server recalculates every pizza price from the database (most expensive flavor + addons) so browser prices are never trusted.

- Delivery eligibility uses BrasilAPI postal-code coordinates and a straight-line radius; submitOrder revalidates eligibility and database fees before any writes, and rejected orders never fall back to WhatsApp.

- Store-owner Mercado Pago credential setup uses authenticated server functions and encrypted per-store secrets; never reuse platform subscription keys for seller payments, because each seller must receive their own sales.
- The owner payment switch retains credentials when disabled and is checked before order writes; pending notifications use the seller's signing key and remain reconcilable while disabled, without bypassing the existing platform checkout activation gates.
