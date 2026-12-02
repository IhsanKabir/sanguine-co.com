// Checks the flower page rules (3 Dec 2026): npx tsx scripts/check-flower-page.ts
// - "Style 1".."Style N" as a product's sizes reads as a numbered style choice.
// - Pieces with one clear price come first in the shop's default order.
import assert from "node:assert/strict";
import { isStyleChoice, styleChipLabel, styleOptionLabel } from "../src/lib/option-labels";
import { hasOnePrice, onePriceFirst } from "../src/lib/pricing";

// Style choice: every size must be "Style <number>" (any case, any spacing).
assert.equal(isStyleChoice(["Style 1", "Style 2", "style 3", "STYLE  4"]), true);
assert.equal(isStyleChoice(["Style 1", "Large"]), false, "a mixed list stays a size list");
assert.equal(isStyleChoice(["S", "M", "L"]), false);
assert.equal(isStyleChoice(["20", "30"]), false, "stem counts stay sizes");
assert.equal(isStyleChoice([]), false);
assert.equal(isStyleChoice(["Style one"]), false);

assert.equal(styleChipLabel("Style 3", "en"), "3");
assert.equal(styleChipLabel("Style 12", "bn"), "১২");
assert.equal(styleChipLabel("XL", "en"), "XL", "anything else passes through");
assert.equal(styleOptionLabel("style 3", "en"), "Style 3");
assert.equal(styleOptionLabel("Style 3", "bn"), "স্টাইল ৩");
assert.equal(styleOptionLabel("Large", "en"), "Large");

// One clear price.
const range = { priceBdt: 0, priceMinBdt: 1500, priceMaxBdt: 8000, preorderOnly: true };
const one = { priceBdt: 1500, priceMinBdt: 1500, priceMaxBdt: 1500, preorderOnly: true };
const legacyOne = { priceBdt: 1000, priceMinBdt: null, priceMaxBdt: null, preorderOnly: true };
const stock = { priceBdt: 1800, priceMinBdt: null, priceMaxBdt: null, preorderOnly: false };
const quote = { priceBdt: 0, priceMinBdt: null, priceMaxBdt: null, preorderOnly: true };
assert.equal(hasOnePrice(range), false);
assert.equal(hasOnePrice(one), true);
assert.equal(hasOnePrice(legacyOne), true, "a preorder piece with only a price reads as one price");
assert.equal(hasOnePrice(stock), true);
assert.equal(hasOnePrice(quote), false);

const items = [
  { id: "a-range", ...range },
  { id: "b-quote", ...quote },
  { id: "c-one", ...one },
  { id: "d-range", ...range },
  { id: "e-one", ...legacyOne },
];
const ordered = onePriceFirst(items);
assert.deepEqual(ordered.map((i) => i.id), ["c-one", "e-one", "a-range", "b-quote", "d-range"],
  "one-price pieces first, everything else keeps its order");
assert.deepEqual(items.map((i) => i.id), ["a-range", "b-quote", "c-one", "d-range", "e-one"], "the input is not changed");

console.log("check-flower-page: all checks passed");
