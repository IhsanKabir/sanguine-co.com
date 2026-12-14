import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { getProductBySlug, getSegmentBySlug, getRelatedProducts, getProductImages, getProductSalesVelocity, getHeroImagesFor, getProductsByIds } from "@/lib/queries";
import { Link } from "@/i18n/routing";
import { formatBdt } from "@/lib/utils";
import { WHATSAPP_NUMBER } from "@/lib/contact";
import Icon from "@/components/storefront/Icon";
import PieceRow from "@/components/storefront/PieceRow";
import WishHeart from "@/components/storefront/WishHeart";
import { toStageItems } from "@/lib/stage-items";
import PdpActionsClient from "@/components/storefront/PdpActionsClient";
import { optionStock } from "@/lib/variant-stock";
import PdpGallery from "@/components/storefront/PdpGallery";
import PdpFigure from "@/components/storefront/PdpFigure";
import PreorderPicker from "@/components/storefront/PreorderPicker";
import SameDayLine from "@/components/storefront/SameDayLine";
import { cutoutFor } from "@/lib/cutouts";
import { getUploadedCutouts } from "@/lib/cutout-store";
import { PdpStateProvider } from "@/components/storefront/PdpStateContext";
import JsonLd from "@/components/seo/JsonLd";
import ReviewsSection from "@/components/storefront/ReviewsSection";
import NotifyMeButton from "@/components/storefront/NotifyMeButton";
import DeliveryEstimate from "@/components/storefront/DeliveryEstimate";
import PlainTextBlock from "@/components/storefront/PlainTextBlock";
import PreorderButton from "@/components/storefront/PreorderButton";
import RecentlyViewedTracker from "@/components/storefront/RecentlyViewedTracker";
import RecentlyViewedStrip from "@/components/storefront/RecentlyViewedStrip";
import ProductViewTracker from "@/components/storefront/ProductViewTracker";
import { listApprovedReviews, findEligibleOrderId } from "@/lib/actions/reviews";
import { getCurrentUser } from "@/lib/auth-utils";
import { db, schema } from "@/lib/db";
import { and, eq } from "drizzle-orm";
import { SITE_URL as BASE } from "@/lib/site-url";
import { priceDisplay, priceDisplayText, schemaOrgOffer, effectiveDepositPct, effectiveReturnWindowDays, depositPctFor } from "@/lib/pricing";
import { getCommerceSettings } from "@/lib/commerce";
import { localizeEstimate, expressCutoffLabel } from "@/lib/delivery";
import { isDhakaOnlySegment } from "@/lib/delivery-scope";
import { ledeOf } from "@/lib/product-name";
import { fitDescription } from "@/lib/seo-text";

type Props = { params: Promise<{ locale: string; slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const p = await getProductBySlug(slug).catch(() => null);
  if (!p) return { title: "Not found" };
  const photos = await getProductImages(p.id).catch(() => []);
  const isBn = locale === "bn";
  const name = (isBn && p.nameBn) || p.name;
  const tm = await getTranslations({ locale });
  const fullText = (isBn && p.descriptionBn) || p.description || tm("pdp.descriptionFallback");
  // Flowers: search titles say what people type ("flower delivery in Dhaka") and the price;
  // the description leads with the price and the delivery promise (lib/seo-text.ts).
  const loc = isBn ? "bn" : "en";
  const shown = priceDisplay(p);
  const priceText = shown.kind === "quote" ? null : priceDisplayText(shown, loc);
  const flowers = isDhakaOnlySegment(p.segmentId);
  const cutoff = flowers ? expressCutoffLabel(loc, (await getCommerceSettings()).expressCutoffMin) : "";
  const title = flowers
    ? priceText ? tm("seo.productTitleDhaka", { name, price: priceText }) : tm("seo.productTitleDhakaNoPrice", { name })
    : name;
  const description = flowers
    ? fitDescription([ledeOf(fullText), priceText ? tm("seo.productDescDhaka", { price: priceText, cutoff }) : ""])
    : fitDescription([fullText]);
  const url = `${BASE}/${locale}/product/${slug}`;
  // Branded 1200×630 card from /api/og: it overlays the first product photo
  // when one exists and falls back to the maison card when none does, so
  // every PDP gets a real share preview (most products have no photography
  // yet). The raw photo stays as a secondary og:image for scrapers that
  // prefer a plain product shot.
  const ogCard = `${BASE}/api/og?slug=${encodeURIComponent(slug)}`;
  const photo = photos[0]?.url;
  const ogImages = [
    { url: ogCard, width: 1200, height: 630, alt: name },
    ...(photo ? [{ url: photo, alt: name }] : []),
  ];
  // Quotation model: never advertise a ৳0 price. Ranges surface their ceiling
  // (Facebook's product meta takes a single amount); quote-only pieces omit
  // the price meta entirely.
  const offerMeta = schemaOrgOffer(p);
  const otherMeta: Record<string, string> = {
    "og:type": "product",
    "product:availability": p.preorderOnly
      ? "available for order"
      : p.stock > 0 ? "in stock" : "out of stock",
  };
  const metaAmount = offerMeta?.price ?? offerMeta?.highPrice;
  if (metaAmount) {
    otherMeta["product:price:amount"] = metaAmount;
    otherMeta["product:price:currency"] = "BDT";
  }
  return {
    title,
    description,
    alternates: {
      canonical: url,
      languages: {
        "en-BD": `${BASE}/en/product/${slug}`,
        "bn-BD": `${BASE}/bn/product/${slug}`,
        "x-default": `${BASE}/en/product/${slug}`,
      },
    },
    openGraph: {
      title,
      description,
      url,
      type: "website",
      locale: isBn ? "bn_BD" : "en_BD",
      images: ogImages,
    },
    // Facebook / LinkedIn / Pinterest render product cards with price +
    // availability when og:type is "product". Next.js's Metadata type
    // doesn't list "product" as an enum value, so we override the meta
    // tag through `other`. The `type: "website"` above only seeds defaults
    //: when both are present, the explicit `og:type` wins in the head.
    other: otherMeta,
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogCard],
    },
  };
}

export default async function ProductPage({ params }: Props) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();

  const p = await getProductBySlug(slug).catch(() => null);
  if (!p) notFound();
  const seg = p.segmentId ? await getSegmentBySlug(p.segmentId).catch(() => null) : null;
  const lookIds = (p.lookProductIds as string[] | null) ?? [];
  const [related, photos, approvedReviews, currentUser, lookItems, velocity, uploadedCutouts] = await Promise.all([
    p.segmentId ? getRelatedProducts(p.id, p.segmentId).catch(() => []) : Promise.resolve([]),
    getProductImages(p.id).catch(() => []),
    listApprovedReviews(p.id).catch(() => []),
    getCurrentUser().catch(() => null),
    lookIds.length > 0 ? getProductsByIds(lookIds).catch(() => []) : Promise.resolve([]),
    getProductSalesVelocity(p.id).catch(() => 0),
    getUploadedCutouts().catch(() => ({})),
  ]);
  const cutout = cutoutFor(p, uploadedCutouts);
  const dhakaOnly = isDhakaOnlySegment(p.segmentId);
  // The scenes under the product (complete the look, more like this): real cut-outs or photos only.
  const rowItems = [...lookItems, ...related];
  const rowPhotos = rowItems.length > 0
    ? await getHeroImagesFor(rowItems.map((i) => i.id)).catch(() => new Map())
    : new Map();
  const rowOpts = {
    locale, uploaded: uploadedCutouts, photos: rowPhotos,
    labels: { madeToOrder: t("pdp.preorderOnly"), priceOnQuote: t("pdp.priceOnQuote") },
  };
  const lookStage = toStageItems(lookItems, rowOpts);
  const relatedStage = toStageItems(related, rowOpts);

  // Quotation-driven pricing state (Phase 1): what the customer sees and what
  // structured data may claim both come from the same helper: no surface may
  // ever render the ৳0 placeholder again.
  const commerce = await getCommerceSettings();
  const display = priceDisplay(p);
  // The share for today or tomorrow, and for a later date (capped at 10%, clause 3.2.10). Bouquets
  // can go out today or tomorrow; other made-to-order pieces are made later, so they always take
  // the cap (lib/pricing.ts deliversWithin48h), and their page shows only that.
  const basePct = effectiveDepositPct(p.preorderDepositPct, commerce.preorderDepositPct);
  const laterDepositPct = depositPctFor(basePct, false);
  const depositPct = dhakaOnly ? basePct : laterDepositPct;
  const returnDays = effectiveReturnWindowDays(p.returnWindowDays, commerce.returnWindowDays);
  /** A bouquet made for the order: deposit and the flower promise instead of COD and returns.
   *  A flower in stock is sold from the bag, cash on delivery, so it keeps the usual lines. */
  const madeFlower = dhakaOnly && (p.preorderOnly || (p.preorderEnabled && p.stock <= 0));
  const offer = schemaOrgOffer(p);

  // Eligibility for writing a review: signed-in customer with a delivered order
  // of this product, who has not already written one. Same rule as submitReview
  // (customerId OR guestEmail) via the shared helper.
  let canWriteReview = false;
  let signedInButIneligible = false;
  if (currentUser) {
    const eligibleOrderId = await findEligibleOrderId(currentUser.id, currentUser.email ?? null, p.id);
    const alreadyReviewed = await db.select({ id: schema.reviews.id }).from(schema.reviews)
      .where(and(eq(schema.reviews.customerId, currentUser.id), eq(schema.reviews.productId, p.id)))
      .limit(1).catch(() => []);
    canWriteReview = !!eligibleOrderId && alreadyReviewed.length === 0;
    signedInButIneligible = !canWriteReview;
  }

  const isBn = locale === "bn";
  const name = (isBn && p.nameBn) || p.name;
  const description = (isBn && p.descriptionBn) || p.description || "";
  // The panel's one line under the name: the first sentence of the first paragraph (full text in 02).
  const lede = ledeOf(description);
  const segName = seg ? ((isBn && seg.nameBn) || seg.name) : "";
  const segTag = seg ? ((isBn && seg.tagBn) || seg.tag) : "";
  // Optional blocks (0018): each shows only when the admin filled it in. The
  // size guide is per category and only relevant when the piece has sizes.
  const details = ((isBn && p.detailsBn) || p.details || "").trim();
  const care = ((isBn && p.careBn) || p.care || "").trim();
  const hasSizes = ((p.sizes as string[] | null) ?? []).length > 0;
  const sizeGuide = hasSizes && seg ? ((isBn && seg.sizeGuideBn) || seg.sizeGuide || "").trim() : "";
  const sellableNow = !p.preorderOnly && p.stock > 0;
  // Per size/colour stock when the piece is counted that way (null otherwise).
  const optionStockMap = sellableNow ? await optionStock(p.id).catch(() => null) : null;

  // Product schema with full Offer (shipping + returns) so Google Shopping
  // can render shipping cost and return-policy snippets in rich results.
  // shippingDetails is the standard for Bangladesh COD-only logistics:
  //: Pathao Courier; the advertised rate is the saved inside-Dhaka rate
  //   (Admin → Settings), the lowest a customer can pay.
  // hasMerchantReturnPolicy follows our /legal/returns: the piece's window,
  // courier-arranged pickup, return shipping paid by the customer unless the
  // piece is defective or incorrect, BDT refund.
  const productLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name,
    sku: p.sku,
    description,
    image: photos.length > 0 ? photos.map((ph) => ph.url) : undefined,
    // Quote-only pieces get NO offers block: a priced Offer would be a lie
    // and Google penalizes page/JSON-LD price mismatches.
    offers: offer ? {
      "@type": offer.type,
      priceCurrency: "BDT",
      ...(offer.price ? { price: offer.price } : {}),
      ...(offer.lowPrice ? { lowPrice: offer.lowPrice, highPrice: offer.highPrice } : {}),
      availability: offer.availability,
      url: `${BASE}/${locale}/product/${p.slug}`,
      seller: { "@type": "Organization", name: "Sanguine" },
      shippingDetails: {
        "@type": "OfferShippingDetails",
        shippingRate: {
          "@type": "MonetaryAmount",
          value: commerce.shippingDhakaBdt,
          currency: "BDT",
        },
        shippingDestination: {
          "@type": "DefinedRegion",
          addressCountry: "BD",
        },
        deliveryTime: {
          "@type": "ShippingDeliveryTime",
          handlingTime: { "@type": "QuantitativeValue", minValue: 1, maxValue: 2, unitCode: "DAY" },
          transitTime: { "@type": "QuantitativeValue", minValue: 3, maxValue: 5, unitCode: "DAY" },
        },
      },
      hasMerchantReturnPolicy: {
        "@type": "MerchantReturnPolicy",
        applicableCountry: "BD",
        returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
        merchantReturnDays: returnDays,
        returnMethod: "https://schema.org/ReturnByMail",
        returnFees: "https://schema.org/ReturnFeesCustomerResponsibility",
      },
    } : undefined,
    aggregateRating: p.reviewCount > 0 ? {
      "@type": "AggregateRating",
      ratingValue: Number(p.rating),
      reviewCount: p.reviewCount,
    } : undefined,
    brand: { "@type": "Brand", name: "Sanguine" },
  };

  const crumbItems: Record<string, unknown>[] = [
    { "@type": "ListItem", position: 1, name: t("nav.maison"), item: `${BASE}/${locale}` },
  ];
  if (seg) {
    crumbItems.push({ "@type": "ListItem", position: 2, name: segName, item: `${BASE}/${locale}/shop/${seg.id}` });
  }
  // Google's BreadcrumbList validator requires the leaf item to carry an
  // `item` URL too, even though it's the page the user is already on. Without
  // it the rich result is silently dropped.
  crumbItems.push({
    "@type": "ListItem",
    position: crumbItems.length + 1,
    name,
    item: `${BASE}/${locale}/product/${p.slug}`,
  });

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbItems,
  };

  return (
    <>
      <JsonLd data={[productLd, breadcrumbLd]} />
      <RecentlyViewedTracker productId={p.id} />
      <ProductViewTracker productId={p.id} path={`/product/${p.slug}`} />
      <div className="crumbs">
        <Link href="/">{t("nav.maison")}</Link>
        {seg && (
          <Link href={`/shop/${seg.id}`}>
            {segName}
          </Link>
        )}
        <span className="current">{name}</span>
      </div>
      <PdpStateProvider>
      <section className="pdp-stage" aria-labelledby="pdp-title">
        <div className="stage-ghost" aria-hidden="true" data-ghost={name} />
        {cutout || photos.length > 0 ? (
          <PdpFigure
            name={name}
            cutout={cutout}
            photos={photos.map((ph) => ({ url: ph.url, alt: ph.alt }))}
            cutoutLabel={dhakaOnly ? t("stage.viewBouquet") : t("stage.viewPiece")}
            photoLabel={t("stage.viewPhoto")}
            listLabel={t("stage.views")}
          />
        ) : (
          <PdpGallery
            photos={[]}
            fallback={{ cat: p.segmentId || "clothing", sku: p.sku, name: p.name, tag: p.tag }}
          />
        )}
        <div className="pdp-panel">
          <WishHeart productId={p.id} className="stage-heart" />
          <p className="stage-panel-k">{segName || segTag}{(segName || segTag) && " · "}{p.preorderOnly ? t("pdp.preorderOnly") : p.sku}</p>
          <h1 id="pdp-title">{name}</h1>
          {lede && <p className="pdp-lede">{lede}</p>}
          {/* A "0.0 · 0 reviews" row reads as a damning score: render only with real reviews. */}
          {p.reviewCount > 0 && (
            <div className="pdp-rating">
              <span className="stars">{"★★★★★".slice(0, Math.round(Number(p.rating)))}{"☆☆☆☆☆".slice(0, 5 - Math.round(Number(p.rating)))}</span>
              <span>{Number(p.rating).toFixed(1)}</span>
              <span>·</span>
              <span>{p.reviewCount} {p.reviewCount === 1 ? t("pdp.review") : t("pdp.reviews")}</span>
            </div>
          )}
          {velocity > 10 && (
            <div className="pdp-velocity">{t("pdp.velocity", { count: velocity })}</div>
          )}
          {/* A made-to-order quote needs no price row: the fine print says how it is priced. */}
          {!(p.preorderOnly && display.kind === "quote") && (
          <div className="pdp-price">
            {display.kind === "quote" ? (
              <span className="now">{t("pdp.priceOnQuote")}</span>
            ) : (
              <span className="now">{priceDisplayText(display, locale as "en" | "bn")}</span>
            )}
            {/* A range is an estimate; one price is the price (the ৳1,500 roses). */}
            {display.kind === "estimate" && display.minBdt !== display.maxBdt && (
              <span style={{ fontSize: 13, color: "var(--ink-soft)" }}>· {t("pdp.estimated")}</span>
            )}
            {display.kind === "fixed" && p.wasBdt && p.wasBdt > display.amountBdt && (
              <>
                <span className="was">{formatBdt(p.wasBdt, locale as "en" | "bn")}</span>
                <span className="save">
                  {t("pdp.save", { pct: Math.round((1 - display.amountBdt / p.wasBdt) * 100) })}
                </span>
              </>
            )}
          </div>
          )}
          {p.preorderOnly && dhakaOnly && <SameDayLine cutoffMin={commerce.expressCutoffMin} />}
          {p.preorderOnly && p.preorderEnabled && (
            <PreorderPicker
              product={{
                id: p.id, slug: p.slug, name, dhakaOnly, canPreorder: true,
                colors: (p.colors as string[] | null) || [],
                sizes: (p.sizes as string[] | null) || [],
              }}
              expressCutoffMin={commerce.expressCutoffMin}
            />
          )}
          {/* Trust line: delivery, payment and returns, on the first screen on a phone. */}
          <ul className="pdp-trust" aria-label={t("pdp.trustLabel")}>
            {sellableNow ? (
              <li><Icon name="arrow" size={13} /><DeliveryEstimate /></li>
            ) : p.preorderOnly || p.preorderEnabled ? (
              <li>
                <Icon name="arrow" size={13} />
                <span>{p.estimatedDelivery
                  ? t("preorder.estimatedDelivery", { when: isDhakaOnlySegment(p.segmentId)
                    ? t("pdp.usuallySameDay", { when: localizeEstimate(p.estimatedDelivery, locale as "en" | "bn") })
                    : localizeEstimate(p.estimatedDelivery, locale as "en" | "bn") })
                  : t("pdp.preorderOnly")}</span>
              </li>
            ) : null}
            {/* Flowers: same-day express for a fixed fee (owner, 2026-11-15). */}
            {isDhakaOnlySegment(p.segmentId) && (p.preorderOnly || p.preorderEnabled) && (
              <li>
                <Icon name="arrow" size={13} />
                <span>{t("pdp.expressLine", { fee: formatBdt(commerce.expressFeeBdt, locale as "en" | "bn"), cutoff: expressCutoffLabel(locale as "en" | "bn", commerce.expressCutoffMin) })}</span>
              </li>
            )}
            {/* A bouquet is confirmed with a bKash deposit, so it carries the flower promise
                (photo before it leaves, change of mind at the door), not cash on delivery and N-day returns. */}
            {madeFlower ? (
              <>
                <li><Icon name="check" size={13} /><span>{t("pdp.depositTitle")}</span></li>
                <li>
                  <Icon name="check" size={13} />
                  <Link href="/legal/returns">{t("pdp.flowerPromiseTitle")}</Link>
                </li>
              </>
            ) : (
              <>
                <li><Icon name="check" size={13} /><span>{t("pdp.codTitle")}</span></li>
                <li>
                  <Icon name="check" size={13} />
                  <Link href="/legal/returns">{t("pdp.returnsTitle", { days: returnDays })}</Link>
                </li>
              </>
            )}
          </ul>
          {p.preorderOnly ? (
            // Made to order: the picker above takes the order in place.
            p.preorderEnabled ? null : (
              <NotifyMeButton productId={p.id} productName={name} defaultEmail={currentUser?.email ?? ""} />
            )
          ) : p.stock > 0 ? (
            <>
              <PdpActionsClient
                product={{
                  productId: p.id,
                  slug: p.slug,
                  sku: p.sku,
                  name,
                  priceBdt: p.priceBdt,
                  cat: p.segmentId || "clothing",
                  image: cutout?.small ?? photos[0]?.url ?? null,
                  imageIsCut: !!cutout,
                }}
                colors={(p.colors as string[] | null) || []}
                sizes={(p.sizes as string[] | null) || []}
                optionStock={optionStockMap}
              />
              {p.preorderEnabled && (
                <PreorderButton
                  slug={p.slug}
                  estimatedDelivery={p.estimatedDelivery}

                  sameDayUsual={isDhakaOnlySegment(p.segmentId)}
                  display={display}
                  depositPct={depositPct}
                  laterDepositPct={laterDepositPct}
                  locale={locale}
                  variant="secondary"
                />
              )}
            </>
          ) : p.preorderEnabled ? (
            <PreorderButton
              slug={p.slug}
              estimatedDelivery={p.estimatedDelivery}

              sameDayUsual={isDhakaOnlySegment(p.segmentId)}
              display={display}
              depositPct={depositPct}
              laterDepositPct={laterDepositPct}
              locale={locale}
            />
          ) : (
            <NotifyMeButton
              productId={p.id}
              productName={name}
              defaultEmail={currentUser?.email ?? ""}
            />
          )}

          {/* Scarcity signals describe sellable stock: meaningless (and
              contradictory) on preorder-only pieces, so they're gated out. */}
          {!p.preorderOnly && p.stock > 0 && p.stock <= 5 && (
            <div className="pdp-scarcity">
              <span className="pdp-scarcity__dot" />
              {t("pdp.scarcity", { count: p.stock })}
            </div>
          )}
          {!p.preorderOnly && p.stock > 5 && p.stock < 10 && (
            <div style={{ fontSize: 12, color: "var(--ink-soft)", marginBottom: 8 }}>
              {t("pdp.remaining", { count: p.stock })}
            </div>
          )}
          {!p.preorderOnly && p.stock === 0 && !p.preorderEnabled && (
            <div style={{ fontSize: 12, color: "var(--ink-soft)", marginBottom: 8 }}>{t("pdp.outOfStock")}</div>
          )}
          {!p.preorderOnly && p.stock === 0 && p.preorderEnabled && (
            <div style={{ fontSize: 12, color: "var(--ink-soft)", marginBottom: 8 }}>{t("pdp.outOfStockPreorder")}</div>
          )}
        </div>
      </section>
      </PdpStateProvider>

      {/* Scene 02: everything that is read rather than chosen. */}
      <section className="pdp-details" aria-labelledby="pdp-details-title">
        <div className="stage-kicker"><span>02</span><h2 id="pdp-details-title">{t("stage.detailsTitle")}</h2></div>
        <div className="pdp-details-body">
          <div className="pdp-details-text">
          {description && <p className="pdp-desc">{description}</p>}
          {p.modelNote && <p className="pdp-model-note">{p.modelNote}</p>}

          {/* Shipping estimate */}
          <div className="pdp-shipping-note">
            <Icon name="arrow" size={13} />
            {dhakaOnly
              ? commerce.freeShippingThresholdBdt > 0
                ? t("pdp.shippingNoteDhaka", {
                    threshold: formatBdt(commerce.freeShippingThresholdBdt, locale as "en" | "bn"),
                    dhaka: formatBdt(commerce.shippingDhakaBdt, locale as "en" | "bn"),
                  })
                : t("pdp.shippingNoteDhakaNoFree", { dhaka: formatBdt(commerce.shippingDhakaBdt, locale as "en" | "bn") })
              : commerce.freeShippingThresholdBdt > 0
              ? t("pdp.shippingNote", {
                  threshold: formatBdt(commerce.freeShippingThresholdBdt, locale as "en" | "bn"),
                  dhaka: formatBdt(commerce.shippingDhakaBdt, locale as "en" | "bn"),
                  outside: formatBdt(commerce.shippingOutsideBdt, locale as "en" | "bn"),
                })
              : t("pdp.shippingNoteNoFree", {
                  dhaka: formatBdt(commerce.shippingDhakaBdt, locale as "en" | "bn"),
                  outside: formatBdt(commerce.shippingOutsideBdt, locale as "en" | "bn"),
                })}
          </div>
          </div>

          {(sizeGuide || details || care) && (
            <div className="pdp-more">
              {sizeGuide && (
                <details>
                  <summary>{t("pdp.sizeGuide")}</summary>
                  <div className="pdp-more-body"><PlainTextBlock text={sizeGuide} /></div>
                </details>
              )}
              {details && (
                <details>
                  <summary>{t("pdp.materials")}</summary>
                  <div className="pdp-more-body"><PlainTextBlock text={details} /></div>
                </details>
              )}
              {care && (
                <details>
                  <summary>{t("pdp.care")}</summary>
                  <div className="pdp-more-body"><PlainTextBlock text={care} /></div>
                </details>
              )}
            </div>
          )}

          <div className="pdp-feats">
            <div className="pdp-feat"><Icon name="check" size={18} /><div><b>{t("pdp.authentic")}</b>{t("pdp.authenticNote")}</div></div>
            <div className="pdp-feat"><Icon name="feather" size={18} /><div><b>{t("pdp.giftService")}</b>{t("pdp.giftServiceNote")}</div></div>
          </div>
          {WHATSAPP_NUMBER && (
            <a
              href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(t("pdp.whatsappText", { name, url: `${BASE}/${locale}/product/${p.slug}` }))}`}
              style={{ display: "inline-block", fontSize: 12, color: "var(--ink-soft)", marginTop: 14, textDecoration: "none" }}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("pdp.whatsappLink")}
            </a>
          )}
        </div>
      </section>
      <div className="pdp-reviews">
      <ReviewsSection
        productId={p.id}
        reviews={approvedReviews}
        canWrite={canWriteReview}
        signedInButIneligible={signedInButIneligible}
        signInHref={`/${locale}/sign-in?next=${encodeURIComponent(`/${locale}/product/${p.slug}`)}`}
      />
      </div>
      <PieceRow n="03" title={t("pdp.completeLook")} items={lookStage} />
      <PieceRow n={lookStage.length > 0 ? "04" : "03"} title={t("pdp.fromSameHouse")} items={relatedStage} />
      <RecentlyViewedStrip excludeId={p.id} />
    </>
  );
}
