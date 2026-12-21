import { requirePermission } from "@/lib/auth-utils";
import { DEFAULT_BUILDER_CATALOG } from "@/lib/builder/catalog";
import { readCatalogOverrides } from "@/lib/builder/catalog-store";
import BuilderPricesClient from "./BuilderPricesClient";

export const dynamic = "force-dynamic";

/** Admin, Bouquet builder: prices, on and off, and stem limits for sanguine-co.com/build. */
export default async function AdminBuilderPage() {
  await requirePermission("products");
  const saved = await readCatalogOverrides();
  return <BuilderPricesClient defaults={DEFAULT_BUILDER_CATALOG} saved={saved} />;
}
