import type { DigitalProductView } from "./digital-products.functions";
import type { Storefront } from "./storefront.functions";
import { isTechnologyStorefront } from "./technology-storefront.ts";

export type PublicStorefrontPageData = NonNullable<Storefront> & {
  digitalProducts: DigitalProductView[];
  premiumSections: { key: string; sortOrder: number; content: unknown }[];
};

export type PublicStorefrontLoaderDependencies = {
  getStorefront: (slug: string) => Promise<Storefront>;
  listPublicDigitalProducts: () => Promise<DigitalProductView[]>;
  getPremiumSections?: (slug: string) => Promise<PublicStorefrontPageData["premiumSections"]>;
};

export function createPublicStorefrontLoader(dependencies: PublicStorefrontLoaderDependencies) {
  return async (slug: string): Promise<PublicStorefrontPageData | null> => {
    const storefront = await dependencies.getStorefront(slug);
    if (!storefront) return null;

    let digitalProducts: DigitalProductView[] = [];
    if (isTechnologyStorefront(storefront.store.slug)) {
      try {
        digitalProducts = await dependencies.listPublicDigitalProducts();
      } catch (error) {
        console.error("Não foi possível carregar os softwares do portfólio.", error);
      }
    }

    const premiumSections =
      storefront.store.is_premium && dependencies.getPremiumSections
        ? await dependencies.getPremiumSections(slug)
        : [];

    return { ...storefront, digitalProducts, premiumSections };
  };
}
