import { getBrand } from "@/lib/actions/admin";
import { getCommerceSettings } from "@/lib/commerce";
import SettingsClient from "./SettingsClient";
import { sslcommerzConfig } from "@/lib/payments/sslcommerz";
import { requirePermission } from "@/lib/auth-utils";
import { isSmsConfigured } from "@/lib/sms/ssl-wireless";
import { readExpressOverrides } from "@/lib/express-fee-store";
import { readShortLinks } from "@/lib/short-link-store";
import { SITE_URL } from "@/lib/site-url";
import { db, schema } from "@/lib/db";
import { asc, eq } from "drizzle-orm";
import type { LinkPage } from "./ShortLinkSettings";

/** The pages an order link can open: every live product, then the flowers shop and the home page. */
async function linkPages(): Promise<LinkPage[]> {
  const rows = await db.select({ name: schema.products.name, slug: schema.products.slug })
    .from(schema.products).where(eq(schema.products.status, "live")).orderBy(asc(schema.products.name));
  return [
    ...rows.map((r) => ({ label: r.name, path: `/en/product/${r.slug}` })),
    { label: "Flowers shop", path: "/en/shop/flowers" },
    { label: "Home page", path: "/en" },
  ];
}

export default async function AdminSettingsPage() {
  const ctx = await requirePermission("settings");
  // Personal express fees name customers by email: only for staff who may see Customers.
  const canSeeCustomers = ctx.has("customers");
  const [brand, commerce, personalExpress, links, pages] = await Promise.all([
    getBrand(),
    getCommerceSettings(),
    canSeeCustomers ? readExpressOverrides().catch(() => ({})) : Promise.resolve(null),
    readShortLinks(),
    linkPages(),
  ]);
  return (
    <SettingsClient
      gateway={(() => {
        const cfg = sslcommerzConfig();
        return cfg ? { connected: true, live: cfg.live } : { connected: false, live: false };
      })()}
      smsConnected={isSmsConfigured()}
      personalExpress={personalExpress}
      orderLinks={{ initial: links, pages, siteUrl: SITE_URL }}
      initialCommerce={commerce} initialBrand={brand || {
      name: "Sanguine",
      tagline: "Garments, flora & small ceremonies",
      email: "concierge@sanguine-co.com",
      announcement: "Complimentary shipping over ৳5,000 · Cash on Delivery available nationwide",
    }} />
  );
}
