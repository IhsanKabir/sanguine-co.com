import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import StageHead from "@/components/storefront/StageHead";
import BuilderClient from "@/components/builder/BuilderClient";
import { readBuilderCatalog } from "@/lib/builder/catalog-store";
import { getCommerceSettings } from "@/lib/commerce";
import { LATER_DATE_DEPOSIT_CAP_PCT } from "@/lib/pricing";
import { WHATSAPP_NUMBER } from "@/lib/contact";
import { SITE_URL as BASE } from "@/lib/site-url";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "builder" });
  const url = `${BASE}/${locale}/build`;
  const title = t("metaTitle");
  const description = t("metaDescription");
  return {
    title: { absolute: title },
    description,
    alternates: {
      canonical: url,
      languages: { "en-BD": `${BASE}/en/build`, "bn-BD": `${BASE}/bn/build`, "x-default": `${BASE}/en/build` },
    },
    openGraph: {
      title, description, url, type: "website", siteName: "Sanguine",
      locale: locale === "bn" ? "bn_BD" : "en_BD",
      images: [{ url: "/api/og", width: 1200, height: 630, alt: "Sanguine" }],
    },
    twitter: { card: "summary_large_image", title, description },
  };
}

/** The bouquet builder: design a bouquet stem by stem, see it drawn and priced, send it. */
export default async function BuildPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("builder");
  const [catalog, commerce] = await Promise.all([readBuilderCatalog(), getCommerceSettings()]);

  return (
    <div className="bld-page">
      <StageHead ghost={t("ghost")} kicker={t("kicker")} title={t("title")} lede={t("lede")} />
      <BuilderClient catalog={catalog} advancePct={commerce.preorderDepositPct}
        laterAdvancePct={LATER_DATE_DEPOSIT_CAP_PCT} whatsappNumber={WHATSAPP_NUMBER} />
    </div>
  );
}
