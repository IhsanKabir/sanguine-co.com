// Checks the search-result text rules: npx tsx scripts/check-seo-text.ts
import assert from "node:assert/strict";
import { fitDescription, lowestPrice } from "../src/lib/seo-text";

// Descriptions: joined sentences, cut at a word boundary under the limit, never mid-word.
assert.equal(fitDescription(["Red roses, made fresh.", "৳1,500."], 155), "Red roses, made fresh. ৳1,500.");
const long = fitDescription(["word ".repeat(60).trim()], 50);
assert.ok(long.length <= 50, `cut to the limit (${long.length})`);
assert.ok(long.endsWith("…"), "a cut ends with an ellipsis");
assert.ok(!/\s…$/.test(long), "no space before the ellipsis");
assert.equal(fitDescription(["Line one\n\nline two."], 155), "Line one line two.", "whitespace collapses");
assert.equal(fitDescription(["", "  ", "Only this."], 155), "Only this.", "empty parts are skipped");

// Lowest price shown in a shop: one-price pieces and range floors; quote-only pieces ignored.
assert.equal(lowestPrice([
  { priceBdt: 0, priceMinBdt: 1500, priceMaxBdt: 8000, preorderOnly: true },
  { priceBdt: 1000, priceMinBdt: 1000, priceMaxBdt: 1000, preorderOnly: true },
  { priceBdt: 0, priceMinBdt: null, priceMaxBdt: null, preorderOnly: true },
]), 1000);
assert.equal(lowestPrice([{ priceBdt: 0, priceMinBdt: null, priceMaxBdt: null, preorderOnly: true }]), null);
assert.equal(lowestPrice([]), null);

console.log("check-seo-text: all checks passed");
