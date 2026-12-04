import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getFashionBannerAction } from "./fashion-banner-action.ts";

describe("getFashionBannerAction", () => {
  it("oculta o CTA por padrão quando a visibilidade não foi habilitada", () => {
    assert.deepEqual(
      getFashionBannerAction({ cta_label: "Ver produtos", cta_href: "#categorias" }),
      { label: "Ver produtos", showCta: false, href: "#categorias" },
    );
  });

  it("mantém oculto o CTA desabilitado e preserva o destino configurado", () => {
    assert.deepEqual(
      getFashionBannerAction({
        cta_visible: false,
        cta_label: "Ver produtos",
        cta_href: "#colecao",
      }),
      { label: "Ver produtos", showCta: false, href: "#colecao" },
    );
  });

  it("oculta CTA sem conteúdo e direciona para o catálogo", () => {
    assert.deepEqual(getFashionBannerAction(null), {
      label: "",
      showCta: false,
      href: "#catalogo",
    });
  });

  it("oculta CTA quando o rótulo está vazio ou contém somente traços", () => {
    assert.equal(
      getFashionBannerAction({ cta_visible: true, cta_label: "   ", cta_href: "#categorias" })
        .showCta,
      false,
    );
    assert.deepEqual(
      getFashionBannerAction({ cta_visible: true, cta_label: " — — ", cta_href: "#categorias" }),
      { label: "— —", showCta: false, href: "#categorias" },
    );
  });

  it("exibe CTA somente quando está habilitado e há rótulo válido", () => {
    assert.deepEqual(
      getFashionBannerAction({
        cta_visible: true,
        cta_label: " Ver produtos ",
        cta_href: "#catalogo",
      }),
      { label: "Ver produtos", showCta: true, href: "#catalogo" },
    );
  });

  it("corrige o destino padrão legado para a âncora existente do catálogo", () => {
    assert.equal(
      getFashionBannerAction({
        cta_visible: true,
        cta_label: "Ver produtos",
        cta_href: "#produtos",
      }).href,
      "#catalogo",
    );
  });

  it("usa catálogo como destino quando o href não foi configurado", () => {
    assert.equal(
      getFashionBannerAction({ cta_visible: true, cta_label: "Ver produtos" }).href,
      "#catalogo",
    );
  });
});
