// Checks the /go/<code> order-link rules: npx tsx scripts/check-short-links.ts
import assert from "node:assert/strict";
import { parseShortLinks, resolveShortLink, targetFromInput, withLocale, SHORT_LINK_FALLBACK } from "../src/lib/short-links";

const links = parseShortLinks({
  gerbera: "/en/product/large-gerbera-mixed-bouquet",
  lily: "/product/multicolor-lily-bouquet",
  "Bad Code": "/en",
  evil: "//evil.example.com",
  full: "https://evil.example.com/x",
  back: "/en\\..\\x",
  num: 5,
});
assert.deepEqual(Object.keys(links).sort(), ["gerbera", "lily"], "malformed entries are dropped, good ones kept");
assert.deepEqual(parseShortLinks(null), {});
assert.deepEqual(parseShortLinks(["/en"]), {});

const q = (s: string) => new URLSearchParams(s);
assert.equal(resolveShortLink(links, "gerbera", q("")), "/en/product/large-gerbera-mixed-bouquet");
assert.equal(resolveShortLink(links, "GERBERA", q("")), "/en/product/large-gerbera-mixed-bouquet", "codes ignore case");
assert.equal(resolveShortLink(links, "lily", q("")), "/en/product/multicolor-lily-bouquet", "the default language is added");
assert.equal(
  resolveShortLink(links, "gerbera", q("utm_source=facebook&utm_campaign=gerbera-reel")),
  "/en/product/large-gerbera-mixed-bouquet?utm_source=facebook&utm_campaign=gerbera-reel",
  "the visit's tracking tags are kept",
);
assert.equal(resolveShortLink(links, "nope", q("")), SHORT_LINK_FALLBACK, "unknown code lands in the flowers shop");
assert.equal(resolveShortLink(links, "../admin", q("")), SHORT_LINK_FALLBACK);
assert.equal(resolveShortLink(links, "nope", q("utm_source=ig")), `${SHORT_LINK_FALLBACK}?utm_source=ig`);
assert.equal(resolveShortLink(links, "gerbera", q("a%20b=1")), "/en/product/large-gerbera-mixed-bouquet", "odd query names are dropped");

assert.equal(withLocale("/bn/product/x"), "/bn/product/x");
assert.equal(withLocale("/"), "/en");
assert.equal(withLocale("/shop/flowers"), "/en/shop/flowers");

const host = "sanguine-co.com";
assert.equal(targetFromInput("https://sanguine-co.com/en/product/x?utm_source=a", host), "/en/product/x", "a pasted address keeps only its path");
assert.equal(targetFromInput("https://www.sanguine-co.com/en/product/x", host), "/en/product/x");
assert.equal(targetFromInput("/en/product/x", host), "/en/product/x");
assert.equal(targetFromInput("https://evil.example.com/en/product/x", host), null, "other sites are refused");
assert.equal(targetFromInput("//evil.example.com", host), null);
assert.equal(targetFromInput("javascript:alert(1)", host), null);
assert.equal(targetFromInput("en/product/x", host), null, "must start with /");

console.log("short links: all checks passed");
