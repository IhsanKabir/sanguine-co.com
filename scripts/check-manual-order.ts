// Checks the manual (WhatsApp) order rules: npx tsx scripts/check-manual-order.ts
import assert from "node:assert/strict";
import { isMadeToOrder, manualUnitPrice, manualTotals, restockOnCancel, sourceNote, ORDER_SOURCES } from "../src/lib/manual-order-rules";

// Made to order: no shelf stock to check or take.
assert.equal(isMadeToOrder({ stock: 0, preorderOnly: true, preorderEnabled: true }), true, "a bouquet");
assert.equal(isMadeToOrder({ stock: 0, preorderOnly: false, preorderEnabled: true }), true, "sold out but open for pre-order");
assert.equal(isMadeToOrder({ stock: 3, preorderOnly: false, preorderEnabled: true }), false, "in stock: sell from the shelf");
assert.equal(isMadeToOrder({ stock: 0, preorderOnly: false, preorderEnabled: false }), false, "plain sold out stays sold out");

// Unit price: a stock piece always at its shop price; a made-to-order piece at the agreed price,
// else its one shop price, else nothing (the form must ask).
const roses = { priceBdt: 1500, priceMinBdt: 1500, priceMaxBdt: 1500 };
const ranged = { priceBdt: 0, priceMinBdt: 1500, priceMaxBdt: 8000 };
const game = { priceBdt: 1800, priceMinBdt: null, priceMaxBdt: null };
assert.equal(manualUnitPrice(game, false, 999), 1800, "a stock piece ignores a typed price");
assert.equal(manualUnitPrice(roses, true, null), 1500);
assert.equal(manualUnitPrice(roses, true, 1400), 1400, "the price agreed in the chat wins");
assert.equal(manualUnitPrice(ranged, true, null), null, "a range needs the agreed price");
assert.equal(manualUnitPrice(ranged, true, 2500), 2500);
assert.equal(manualUnitPrice(ranged, true, 0), null, "zero is not a price");

// Totals: the deposit already paid comes off what the rider collects.
assert.deepEqual(manualTotals(1500, 80, 450), { ok: true, collectBdt: 1130, depositPaidBdt: 450 });
assert.deepEqual(manualTotals(1500, 80, 0), { ok: true, collectBdt: 1580, depositPaidBdt: 0 });
assert.deepEqual(manualTotals(1500, 80, 1580), { ok: true, collectBdt: 0, depositPaidBdt: 1580 }, "paid in full");
assert.equal(manualTotals(1500, 80, 1600).ok, false, "a deposit above the total is refused");
assert.equal(manualTotals(1500, 80, -5).ok, false);

// Source note: what Admin shows in the order's notes.
assert.equal(sourceNote("whatsapp", "style 3"), "[manual · WhatsApp] style 3");
assert.equal(sourceNote("facebook", null), "[manual · Facebook]");
assert.ok(ORDER_SOURCES.includes("whatsapp"));

// Cancel puts back only what was taken: a bouquet line took no stock, so it gets none back.
const bouquet = { stock: 0, preorderOnly: true, preorderEnabled: true };
const shelf = { stock: 2, preorderOnly: false, preorderEnabled: false };
assert.equal(restockOnCancel("roses", new Set(), bouquet), false, "a bouquet line took nothing");
assert.equal(restockOnCancel("game", new Set(["game"]), shelf), true, "a logged shelf line goes back");
assert.equal(restockOnCancel("game", new Set(), shelf), true, "an old order without a log still goes back");
assert.equal(restockOnCancel("dress", new Set(["dress"]), { stock: 0, preorderOnly: false, preorderEnabled: true }), true,
  "a sold-out piece that did take stock gets it back");
assert.equal(restockOnCancel("gone", new Set(), null), true, "a deleted product keeps the old behaviour");

console.log("check-manual-order: all checks passed");
