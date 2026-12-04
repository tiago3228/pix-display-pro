type FashionBannerContent = {
  cta_label?: string | null;
  cta_href?: string | null;
  cta_visible?: boolean | null;
} | null;

export function getFashionBannerAction(content: FashionBannerContent) {
  const label = content?.cta_label?.trim() ?? "";
  const hasValidLabel = label.length > 0 && !/^[-–—\s]+$/u.test(label);
  const showCta = content?.cta_visible === true && hasValidLabel;
  const configuredHref = content?.cta_href?.trim() ?? "";
  const href = !configuredHref || configuredHref === "#produtos" ? "#catalogo" : configuredHref;

  return { label, showCta, href };
}
