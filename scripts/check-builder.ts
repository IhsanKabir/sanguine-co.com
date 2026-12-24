// Checks the bouquet builder's prices, saved price list and design links: npx tsx scripts/check-builder.ts
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import {
  DEFAULT_BUILDER_CATALOG as catalog,
  applyCatalogOverrides,
  ladderAddOn,
  colourIsOn,
  ladderPrice,
  parseCatalogOverrides,
} from "../src/lib/builder/catalog";
import { designFromParams, designToParams, emptyDesign, MAX_STEMS_PER_COLOUR, type Design } from "../src/lib/builder/design";
import { MAKING_LABEL, extraGroupTotal, priceDesign } from "../src/lib/builder/price";
import { MAX_DRAWN_HEADS, bouquetScale, insideShape, layoutDesign } from "../src/lib/builder/layout";
import { searchBuilder } from "../src/lib/builder/search";
import { BOUQUET_EXTENT, CREAM_TINT, bouquetTint, fitView, quickPicks } from "../src/lib/builder/view";
import { addFlowerAt, arrangeForMe, designSummary, groupCount, moveFlower, removeFlower, setFiller, setShape, stepExtra, stepStems } from "../src/lib/builder/edit";

const design = (patch: Partial<Design>): Design => ({ ...emptyDesign(catalog), ...patch });
const problems = (d: Design, c = catalog) => priceDesign(c, d).problems.join(" ");

// Prices
{
  const empty = priceDesign(catalog, emptyDesign(catalog));
  assert.equal(empty.total, 0, "an empty design costs nothing");
  assert.ok(empty.problems.includes("Add at least one flower."), "and asks for flowers");

  const heart = priceDesign(catalog, design({ shape: "heart", stems: { "rose-red": 20 } }));
  assert.equal(heart.stems, 20);
  assert.equal(heart.total, 1305, "20 roses priced on the ready-bouquet ladder, between 12 (990) and 25 (1,500)");
  assert.equal(heart.makingIncluded, true);
  assert.ok(!heart.lines.some((l) => l.label === MAKING_LABEL), "roses already include the making charge");
  for (const [n, price] of [[12, 990], [25, 1500], [50, 2950], [100, 5000]] as const) {
    assert.equal(priceDesign(catalog, design({ shape: "dome", stems: { "rose-red": n } })).total, price, `${n} roses = the ready bouquet's ৳${price} (owner, 21 Dec)`);
  }
  assert.equal(priceDesign(catalog, design({ stems: { "rose-red": 6, "rose-pink": 6 } })).total, 990, "12 roses in two colours are still 12 roses");
  const rose = catalog.kinds.find((k) => k.id === "rose")!.ladder!;
  assert.equal(ladderPrice(rose, 10), 915, "below the first step, at the first stretch's rate, ending in 5");
  assert.equal(ladderPrice(rose, 120), 5825, "past the last step, at the last stretch's rate");
  for (let n = 10; n <= 120; n++) {
    assert.ok(ladderPrice(rose, n) > ladderPrice(rose, n - 1) || n === 10, `${n} roses cost more than ${n - 1}`);
    const p = ladderPrice(rose, n);
    assert.ok(rose.some((s) => s.stems === n) || p % 10 === 5, `${n} roses at ৳${p} ends in 5`);
  }
  assert.deepEqual(heart.problems, []);

  assert.match(problems(design({ stems: { "rose-red": 5 } })), /at least 10/, "standard roses need 10 stems");
  const premium = priceDesign(catalog, design({ stems: { "premium-rose-red": 5 } }));
  assert.deepEqual(premium.problems, [], "premium roses come in any number");
  assert.equal(premium.total, catalog.baseFee + 5 * 315);
  assert.equal(problems(design({ stems: { "rose-red": 6, "rose-white": 6 } })), "", "colours count together");

  assert.match(problems(design({ shape: "dome", stems: { "lily-white": 3 } })), /at least 10 stems/, "dome minimum");
  assert.match(problems(design({ stems: { "rose-red": 200 } })), /at most 60 stems/, "classic maximum");

  const full = catalog.fillers.find((f) => f.id === "babys-breath")!.levels.find((l) => l.id === "full")!.price;
  const rich = priceDesign(catalog, design({
    stems: { "lily-white": 3, "rose-red": 10 },
    fillers: { "babys-breath": "full" },
    extras: { "crochet-rose": 1, "crochet-lily": 1, keychain: 1 },
  }));
  const lily = catalog.kinds.find((k) => k.id === "lily")!.ladder!;
  assert.equal(rich.total, ladderPrice(rose, 10) + ladderAddOn(lily, 3) + full + 995 + 500 + 315, "filler and extras added; roses carry the making, lilies join without it");
  const gerberas = priceDesign(catalog, design({ stems: { "gerbera-orange": 5 } }));
  assert.equal(gerberas.total, catalog.baseFee + 5 * 75, "without roses or lilies the making charge is added");
  assert.equal(priceDesign(catalog, design({ stems: { "lily-white": 1 } })).total, 1250, "one lily stem = the ready Single Lily, ৳1,250 (owner, 21 Dec)");
  assert.equal(priceDesign(catalog, design({ stems: { "lily-pink": 2 } })).total, 2245, "each more lily stem at ৳995");
  assert.equal(priceDesign(catalog, design({ stems: { "rose-red": 12, "lily-white": 1 } })).total, 990 + 995, "roses and a lily: the making is paid once");
  const both = priceDesign(catalog, design({ stems: { "rose-red": 12, "lily-white": 1 } }));
  assert.equal(both.lines.filter((l) => l.label.includes("making included")).length, 1, "only one line carries the making");
  assert.ok(rich.lines.some((l) => l.label === "Baby's breath (full)"));

  assert.equal(extraGroupTotal([995, 500], 0), 0);
  assert.equal(extraGroupTotal([995, 500], 1), 995);
  assert.equal(extraGroupTotal([995, 500], 2), 1495, "two crochet flowers for 1,495");
  assert.equal(extraGroupTotal([995, 500], 3), 1995, "the last step repeats");

  const lilyOff = applyCatalogOverrides(catalog, { off: ["lily"] });
  const priced = priceDesign(lilyOff, design({ stems: { "lily-white": 3, "rose-red": 10, "tulip-blue": 4 } }));
  assert.equal(priced.total, ladderPrice(rose, 10), "switched-off and unknown flowers are not charged");
  assert.match(priced.problems.join(" "), /not available/, "and the customer is told");
}

// The price list saved in Admin
{
  const next = applyCatalogOverrides(catalog, {
    baseFee: 995,
    stemPrices: { rose: 55, nothing: 9 },
    fillerPrices: { "babys-breath": { light: 395 } },
    extraPrices: { "crochet-flower": [1045, 545] },
    limits: { heart: { min: 25, max: 150 } },
  });
  assert.equal(next.baseFee, 995);
  assert.equal(next.kinds.find((k) => k.id === "rose")!.pricePerStem, 55);
  assert.equal(next.fillers.find((f) => f.id === "babys-breath")!.levels.find((l) => l.id === "light")!.price, 395);
  assert.deepEqual(next.extraGroups.find((g) => g.id === "crochet-flower")!.prices, [1045, 545]);
  assert.deepEqual(next.limits.heart, { min: 25, max: 150 });
  assert.equal(next.kinds.some((k) => k.id === "nothing"), false, "unknown ids are ignored");
  assert.equal(catalog.kinds.find((k) => k.id === "rose")!.pricePerStem, 45, "the defaults are never changed");

  assert.deepEqual(parseCatalogOverrides("nonsense"), {}, "a broken saved value falls back to the defaults");
  assert.deepEqual(parseCatalogOverrides({ baseFee: -5 }), {});
  assert.deepEqual(parseCatalogOverrides(null), {});
  assert.deepEqual(parseCatalogOverrides({ limits: { dome: { min: 50, max: 10 } } }), {}, "min above max is refused");
}

// Designs in the page address
{
  const d: Design = {
    ...emptyDesign(catalog),
    shape: "dome",
    stems: { "rose-red": 17, "lily-white": 2 },
    fillers: { "babys-breath": "light" },
    wrap: "black-gold",
    ribbon: "gold",
    extras: { keychain: 1 },
  };
  assert.deepEqual(designFromParams(new URLSearchParams(designToParams(d)), catalog), d, "round trip");
  assert.ok(new URLSearchParams(designToParams(design({ stems: { "rose-red": 12 } }))).toString().length < 80, "short address");

  assert.deepEqual(designFromParams(new URLSearchParams(""), catalog), emptyDesign(catalog));
  assert.deepEqual(designFromParams(new URLSearchParams("s=star&w=gold-leaf&r=&f=..,rose-red.x"), catalog), emptyDesign(catalog), "a broken address gives the starting design");
  assert.deepEqual(
    designFromParams(new URLSearchParams("f=rose-red.9999,tulip-blue.3,lily-white.-4,lily-pink.2.5"), catalog).stems,
    { "rose-red": MAX_STEMS_PER_COLOUR },
    "unknown flowers are dropped and counts kept within limits",
  );
  const redOff = applyCatalogOverrides(catalog, { off: ["rose-red"] });
  assert.deepEqual(designFromParams(new URLSearchParams("f=rose-red.12,rose-white.12"), redOff).stems, { "rose-white": 12 }, "a switched-off colour is dropped from an old link");
}

// The drawing
{
  const d = design({ shape: "heart", stems: { "rose-red": 14, "lily-white": 3 }, fillers: { "babys-breath": "medium" } });
  const a = layoutDesign(catalog, d);
  assert.deepEqual(layoutDesign(catalog, { ...d }), a, "the same design always draws the same bouquet");
  assert.deepEqual(layoutDesign(catalog, { ...d, wrap: "kraft", ribbon: "red" }).heads, a.heads, "changing the wrap does not move the flowers");
  assert.equal(a.heads.length, 17, "one head per stem");
  assert.ok(a.heads.every((h) => insideShape("heart", h.x, h.y)), "every head sits inside the shape");
  assert.ok(a.heads.slice(1).every((h, i) => h.y >= a.heads[i].y), "drawn back to front");
  assert.equal(a.babysBreath.length, 8);
  assert.notDeepEqual(layoutDesign(catalog, design({ ...d, stems: { "rose-red": 15, "lily-white": 3 } })).heads.map((h) => h.x), a.heads.map((h) => h.x), "a different design draws differently");
  for (const shape of ["classic", "dome", "heart"] as const) {
    const big = layoutDesign(catalog, design({ shape, stems: { "rose-red": 200 } }));
    assert.equal(big.heads.length, MAX_DRAWN_HEADS, "very large bouquets draw at most the cap");
    assert.ok(big.heads.every((h) => insideShape(shape, h.x, h.y)), `${shape}: nothing falls outside`);
  }
}

// Every flower colour points at a picture that exists, and every price ends off-round.
{
  for (const c of catalog.colours) {
    assert.ok(existsSync(join(process.cwd(), "public", c.image)), `picture for ${c.id} is missing: ${c.image}`);
  }
  const round = (n: number) => n > 0 && n % 50 === 0;
  for (const k of catalog.kinds) assert.ok(!round(k.pricePerStem), `${k.name} at ৳${k.pricePerStem} is a flat round price`);
  assert.ok(!round(catalog.baseFee), "the making charge is a flat round price");
}

// Editing: the buttons on the page.
{
  const start = emptyDesign(catalog);
  const roses = stepStems(catalog, start, "rose-red", 1);
  assert.equal(roses.stems["rose-red"], 10, "the first plus on roses adds the 10-stem minimum");
  assert.equal(start.stems["rose-red"], undefined, "editing never changes the old design (Undo keeps it)");
  assert.equal(stepStems(catalog, roses, "rose-pink", 1).stems["rose-pink"], 1, "once roses are in, another colour adds one");
  assert.equal(stepStems(catalog, start, "lily-white", 1).stems["lily-white"], 1, "a flower without a minimum adds one");
  const back = stepStems(catalog, stepStems(catalog, start, "lily-white", 1), "lily-white", -1);
  assert.ok(!("lily-white" in back.stems), "minus to zero removes the flower from the design");
  assert.equal(stepStems(catalog, start, "lily-white", -1), start, "minus at zero changes nothing");
  assert.equal(stepStems(catalog, start, "no-such-flower", 1), start, "an unknown flower changes nothing");

  let d = start;
  for (let i = 0; i < 5; i++) d = stepExtra(catalog, d, "keychain", 1);
  assert.equal(groupCount(catalog, d, "keychain"), 3, "keychains stop at the group's most (3)");
  d = stepExtra(catalog, stepExtra(catalog, start, "crochet-rose", 1), "crochet-lily", 1);
  assert.equal(priceDesign(catalog, { ...d, stems: { "lily-white": 1 } }).lines.at(-1)?.amount, 1495, "two crochet flowers cost 995 + 500");

  const withBreath = setFiller(start, "babys-breath", "medium");
  assert.equal(withBreath.fillers["babys-breath"], "medium");
  assert.ok(!("babys-breath" in setFiller(withBreath, "babys-breath", null).fillers), "None removes the filler");
}

// The WhatsApp summary names everything, the total and the link back to the design.
{
  const d = design({ stems: { "rose-red": 12 }, fillers: { "babys-breath": "light" }, wrap: "black-gold", ribbon: "gold" });
  const priced = priceDesign(catalog, d);
  const text = designSummary(catalog, d, priced, "https://sanguine-co.com/en/build?s=classic", (n) => `Tk ${n}`);
  for (const part of ["Roses, 12 red (wrap and making included)", "Baby's breath (light)", "Black and gold", "Gold", `Total: Tk ${priced.total}`, "https://sanguine-co.com/en/build?s=classic"]) {
    assert.ok(text.includes(part), `summary is missing "${part}"`);
  }
  assert.ok(!text.includes(String.fromCharCode(8212)), "no em dashes in the summary");
}

// A free line (green leaves) says "free" in the WhatsApp message, never a zero price.
{
  const d = design({ stems: { "rose-red": 12 }, fillers: { leaves: "light" } });
  const priced = priceDesign(catalog, d);
  assert.ok(priced.lines.some((l) => l.amount === 0), "the test needs a free line");
  const text = designSummary(catalog, d, priced, "https://sanguine-co.com/en/build", (n) => `Tk ${n}`);
  assert.ok(text.includes("Green leaves (light): free"), "a free line says free");
  assert.ok(!text.includes("Tk 0"), "no zero price in the summary");
}

// A sent design is stored as its own link read back through the same parser, so the Admin
// link opens exactly the bouquet that was sent (recordBuilderSend).
{
  const sent = design({ stems: { "rose-red": 20, "lily-white": 2 }, fillers: { "babys-breath": "medium" }, wrap: "black-gold", ribbon: "gold" });
  const query = new URLSearchParams(designToParams(sent)).toString();
  const back = designFromParams(new URLSearchParams(query), catalog);
  assert.deepEqual(priceDesign(catalog, back), priceDesign(catalog, sent), "the stored link prices the same");
  assert.equal(priceDesign(catalog, designFromParams(new URLSearchParams("f=nothing.5&s=zzz"), catalog)).stems, 0,
    "a made-up link has no stems, so it is not recorded");
}

// Moving flowers by hand: both ways of placing work, and a moved bouquet travels in its link.
{
  const base = design({ stems: { "rose-red": 12, "lily-white": 2 } });
  const before = layoutDesign(catalog, base);
  assert.equal(before.pinned, false, "a new design is placed automatically");
  const target = before.heads.find((h) => h.key === "lily-white.0")!;
  const moved = moveFlower(base, before.heads, "lily-white.0", 10, 40);
  const after = layoutDesign(catalog, moved);
  assert.equal(after.pinned, true);
  const lily = after.heads.find((h) => h.key === "lily-white.0")!;
  assert.deepEqual([lily.x, lily.y], [10, 40], "the dragged flower is where it was dropped");
  assert.notDeepEqual([target.x, target.y], [10, 40]);
  for (const h of before.heads.filter((x) => x.key !== "lily-white.0")) {
    const now = after.heads.find((x) => x.key === h.key)!;
    assert.ok(Math.abs(now.x - h.x) <= 0.5 && Math.abs(now.y - h.y) <= 0.5, `${h.key} did not jump when another flower moved`);
  }

  const far = moveFlower(base, before.heads, "rose-red.0", 400, -400);
  const [fx, fy] = far.pins["rose-red.0"];
  assert.ok(insideShape(base.shape, fx / 1.25, fy / 1.25) && Math.hypot(fx, fy) < 260, "a flower dropped far outside the bouquet stops near its edge");
  const near = moveFlower(base, before.heads, "rose-red.0", 0, -150);
  assert.deepEqual(near.pins["rose-red.0"].slice(0, 2), [0, -150], "a hand-placed flower may sit a little past the automatic area");

  const link = new URLSearchParams(designToParams(moved));
  const reopened = designFromParams(new URLSearchParams(link.toString()), catalog);
  assert.deepEqual(layoutDesign(catalog, reopened).heads, after.heads, "the link reopens the same arrangement");

  const more = stepStems(catalog, moved, "rose-pink", 1);
  const grown = layoutDesign(catalog, more);
  assert.deepEqual(grown.heads.find((h) => h.key === "lily-white.0")!.x, 10, "adding flowers keeps the moved ones in place");
  assert.equal(grown.heads.length, 15, "the new flower is drawn too");

  const fewer = stepStems(catalog, moved, "lily-white", -1);
  assert.ok(!designToParams(fewer).p?.includes("lily-white.1_"), "a removed stem's place is dropped from the link");
  assert.deepEqual(arrangeForMe(moved).pins, {}, "Arrange for me goes back to automatic");
  assert.deepEqual(setShape(moved, "heart").pins, {}, "a new shape is arranged afresh");
  assert.deepEqual(designFromParams(new URLSearchParams("f=rose-red.10&p=rose-red.9_1_2,rose-red.10_3_4,bad,rose-red.1_999_0"), catalog).pins,
    { "rose-red.9": [1, 2] }, "pins for missing stems, bad text or far outside are ignored");
}

// A lily stem is drawn with its 3 blooms; a dropped flower comes to the front.
{
  const d = design({ stems: { "lily-white": 1, "rose-red": 10 } });
  const lay = layoutDesign(catalog, d);
  assert.equal(lay.heads.find((h) => h.key === "lily-white.0")!.blooms, 3, "one lily stem carries 3 blooms");
  assert.equal(lay.heads.find((h) => h.key === "rose-red.0")!.blooms, 1);
  const dropped = moveFlower(d, lay.heads, "rose-red.2", 0, 0);
  const after = layoutDesign(catalog, dropped);
  assert.equal(after.heads.at(-1)!.key, "rose-red.2", "the dropped flower is drawn in front of the rest");
  const again = moveFlower(dropped, after.heads, "rose-red.5", 20, 20);
  const last = layoutDesign(catalog, again).heads.slice(-2).map((h) => h.key);
  assert.deepEqual(last, ["rose-red.2", "rose-red.5"], "the last flower dropped is on top, the one before just behind");
  assert.ok(!designToParams(again).p!.match(/_\d{3,}(,|$)/), "front-to-back numbers stay small in the link");
}

// Search in English, Bangla and Banglish.
{
  const ids = (q: string) => searchBuilder(catalog, q).colours.map((c) => c.id);
  for (const q of ["red rose", "lal golap", "লাল গোলাপ", "Lal Golap"]) assert.deepEqual(ids(q), ["rose-red", "premium-rose-red"], `"${q}" finds red roses`);
  for (const q of ["sunflower", "surjomukhi", "shurjomukhi", "সূর্যমুখী", "সুর্যমুখি"]) assert.deepEqual(ids(q), ["sunflower"], `"${q}" finds sunflowers`);
  assert.ok(ids("gulap").includes("rose-pink") && ids("gulap").every((id) => id.includes("rose")), "a misspelt rose still finds roses only");
  assert.ok(ids("golapi").length > 0 && ids("golapi").every((id) => id.endsWith("pink")), "golapi is the colour pink");
  assert.deepEqual(ids("sada lili"), ["lily-white"]);
  assert.deepEqual(ids("orkid"), ["orchid-purple"]);
  assert.ok(ids("হালকা গোলাপি").includes("rose-blush"), "light pink in Bangla");
  assert.deepEqual(searchBuilder(catalog, "baby's breath").others, ["babys-breath"]);
  assert.ok(searchBuilder(catalog, "ক্রুশ").others.includes("crochet-lily"), "crochet in Bangla finds the crochet flowers");
  assert.deepEqual(searchBuilder(catalog, "xyz"), { colours: [], others: [] });
  assert.deepEqual(searchBuilder(catalog, "   "), { colours: [], others: [] });
}

// Drag and drop between the list and the bouquet.
{
  const d = design({ stems: { "rose-red": 10, "lily-white": 1 } });
  const lay = layoutDesign(catalog, d);
  const added = addFlowerAt(catalog, d, lay.heads, "gerbera-orange", 20, -60);
  assert.equal(added.stems["gerbera-orange"], 1, "a flower dropped in adds one stem");
  const after = layoutDesign(catalog, added);
  const g = after.heads.find((h) => h.key === "gerbera-orange.0")!;
  assert.deepEqual([g.x, g.y], [20, -60], "it stands where it was dropped");
  assert.equal(after.heads.at(-1)!.key, "gerbera-orange.0", "in front");
  for (const h of lay.heads) {
    const now = after.heads.find((x) => x.key === h.key)!;
    assert.ok(Math.abs(now.x - h.x) <= 0.5 && Math.abs(now.y - h.y) <= 0.5, `${h.key} stayed put when a flower was added`);
  }
  const firstRose = addFlowerAt(catalog, design({}), [], "rose-pink", 0, 0);
  assert.equal(firstRose.stems["rose-pink"], 10, "dropping the first rose brings the 10-stem minimum");

  const gone = removeFlower(added, after.heads, "rose-red.3");
  assert.equal(gone.stems["rose-red"], 9, "dragging a flower out removes that stem");
  const left = layoutDesign(catalog, gone);
  const was = (k: string) => after.heads.find((h) => h.key === k)!;
  const is = (k: string) => left.heads.find((h) => h.key === k)!;
  assert.deepEqual([is("rose-red.3").x, is("rose-red.3").y], [Math.round(was("rose-red.4").x), Math.round(was("rose-red.4").y)], "the roses after it keep their places under new numbers");
  assert.deepEqual([is("lily-white.0").x, is("lily-white.0").y], [Math.round(was("lily-white.0").x), Math.round(was("lily-white.0").y)], "other flowers stay put");
  assert.ok(!left.heads.some((h) => h.key === "rose-red.9"));
  const last = removeFlower(added, after.heads, "gerbera-orange.0");
  assert.ok(!("gerbera-orange" in last.stems), "removing the only stem removes the colour");
  assert.equal(removeFlower(d, lay.heads, "rose-red.99"), d, "a flower that is not there changes nothing");
}

// Fillers, extras, wrap and ribbon never move a flower; the bouquet grows with its flowers.
{
  const base = design({ stems: { "rose-red": 12, "lily-white": 1 } });
  const where = (d: Design) => layoutDesign(catalog, d).heads.map((h) => `${h.key}@${h.x},${h.y}`).join(" ");
  const plain = where(base);
  const changes: Partial<Design>[] = [
    { fillers: { "babys-breath": "full" } },
    { fillers: { leaves: "light", "babys-breath": "light" } },
    { extras: { keychain: 2, "crochet-lily": 1 } },
    { wrap: "kraft", ribbon: "gold" },
  ];
  for (const change of changes) assert.equal(where({ ...base, ...change }), plain, `${JSON.stringify(change)} does not move any flower`);

  const sprigs = layoutDesign(catalog, { ...base, fillers: { "babys-breath": "full" } }).babysBreath;
  assert.equal(sprigs.length, 13);
  assert.ok(sprigs.every((s) => insideShape(base.shape, s.x * 0.92, s.y * 0.92)), "baby's breath stays inside the bouquet");

  const size = (n: number) => layoutDesign(catalog, design({ shape: "dome", stems: { "rose-red": n } })).scale;
  assert.ok(size(10) < size(25) && size(25) < size(60), "more roses, bigger bouquet");
  assert.equal(bouquetScale(1), 0.62, "a single stem is drawn small, not tiny");
  assert.ok(size(120) <= 1.12, "and the largest still fits the picture");
  const one = layoutDesign(catalog, design({ stems: { "lily-white": 1 } }));
  assert.ok(one.scale < 0.7, "one lily stem (3 blooms) is a small bouquet");
  // Positions drawn before the photo look (22 Dec 2026): links saved earlier must open the same bouquet.
  const drawn = (shape: Design["shape"], stems: Design["stems"]) => layoutDesign(catalog, design({ shape, stems })).heads.map((h) => `${h.key}@${h.x},${h.y}`).join(" ");
  assert.equal(drawn("classic", { "rose-red": 20 }), "rose-red.11@-3.8,-149.7 rose-red.1@63.3,-136.1 rose-red.3@-58,-117 rose-red.16@86.3,-98.2 rose-red.18@-100.5,-98.2 rose-red.13@18.4,-96.7 rose-red.9@-21.5,-62.9 rose-red.7@115.8,-60.3 rose-red.5@44,-50.9 rose-red.6@-112.3,-43.2 rose-red.19@-74.2,-31.4 rose-red.17@6.7,-19.7 rose-red.0@-44.7,-1.9 rose-red.15@-100.5,8.6 rose-red.2@102.7,11.4 rose-red.10@41.5,14.6 rose-red.14@-23.8,43.9 rose-red.8@-82.8,59.5 rose-red.12@74.2,59.5 rose-red.4@11.7,85.6", "an old 20-rose link draws as before");
  assert.equal(drawn("heart", { "rose-pink": 10, "lily-white": 2 }), "lily-white.1@92.5,-160.1 rose-pink.4@-38.5,-142.3 rose-pink.0@-123.9,-135.9 rose-pink.9@133.7,-97.7 rose-pink.8@-86.6,-73 rose-pink.6@68.7,-71.3 rose-pink.3@-7.7,-62.8 rose-pink.1@123.3,-18.7 rose-pink.2@-122.5,-8 rose-pink.7@-48.8,-2.8 rose-pink.5@70.1,47.4 lily-white.0@-15.3,61.3", "an old heart link draws as before");
  for (const shape of ["classic", "dome", "heart"] as const) {
    const [h] = layoutDesign(catalog, design({ shape, stems: { "lily-white": 1 } })).heads;
    assert.ok(Math.abs(h.x) <= 1 && Math.abs(h.y + 20) <= 1, `a single ${shape} stem sits in the middle of the wrap, not in a corner`);
  }
  for (const wrap of catalog.wraps) assert.ok(existsSync(join(process.cwd(), "public", "builder", "wraps", `${wrap.id}.webp`)), `wrap photo for ${wrap.id} is missing`);
  for (const ribbon of catalog.ribbons) assert.ok(existsSync(join(process.cwd(), "public", "builder", "wraps", `bow-${ribbon.id}.webp`)), `bow photo for ${ribbon.id} is missing`);

  // Too many stems for the shape: the message says which shape takes them (100 roses are on the rose ladder).
  assert.equal(problems(design({ shape: "classic", stems: { "rose-red": 100 } })), "A classic bouquet holds at most 60 stems: choose Round dome for more.", "100 roses in a classic point to a round dome");
  assert.equal(problems(design({ shape: "dome", stems: { "rose-red": 100 } })), "", "100 roses fit a round dome");
  // Red roses are drawn from several real heads, not one picture repeated; the same link draws the same heads.
  const roses20 = layoutDesign(catalog, design({ stems: { "rose-red": 20 } })).heads;
  const looks = new Set(roses20.map((h) => h.image));
  assert.ok(looks.size >= 6, `20 red roses show at least 6 different heads (got ${looks.size})`);
  assert.deepEqual(layoutDesign(catalog, design({ stems: { "rose-red": 20 } })).heads.map((h) => h.image), roses20.map((h) => h.image), "the same design draws the same heads");
  for (const c of catalog.colours) for (const img of c.variants ?? []) assert.ok(existsSync(join(process.cwd(), "public", img)), `picture ${img} is missing`);
  // Full screen's flower row: what is in the bouquet first (most stems first), then everything else on sale, once each.
  const mixed = design({ stems: { "lily-white": 1, "rose-red": 20, "sunflower": 2 } });
  const row = quickPicks(catalog, mixed).map((c) => c.id);
  assert.deepEqual(row.slice(0, 3), ["rose-red", "sunflower", "lily-white"], "the bouquet's own flowers lead the row, most stems first");
  assert.equal(new Set(row).size, row.length, "each flower once");
  assert.equal(row.length, catalog.colours.filter((c) => colourIsOn(catalog, c.id)).length, "every flower on sale is in the row");
  // Full screen's background: a soft tint of the bouquet's main colour; cream when empty.
  assert.equal(bouquetTint(catalog, design({ stems: {} })), CREAM_TINT, "an empty bouquet sits on cream");
  const redTint = bouquetTint(catalog, design({ stems: { "rose-red": 20, "lily-white": 1 } }));
  assert.notEqual(redTint, CREAM_TINT, "red roses tint the background");
  assert.notEqual(bouquetTint(catalog, design({ stems: { "sunflower": 5 } })), redTint, "sunflowers tint it differently from red roses");
  for (const c of catalog.colours) assert.match(bouquetTint(catalog, design({ stems: { [c.id]: 20 } })), /^#[0-9a-f]{6}$/, `${c.id} has a tint`);
  // The drawing's frame fits the bouquet: everything shows, and a small bouquet is not lost in empty space.
  for (const scale of [0.62, 0.8, 1, 1.08]) for (const kx of [1, 1.12]) for (const spike of [false, true]) {
    const centreY = -40 - Math.max(0, scale - 1) * 160;
    const v = fitView(scale, centreY, kx, spike);
    const top = centreY + scale * (spike ? BOUQUET_EXTENT.spikeTop : BOUQUET_EXTENT.top), bottom = centreY + scale * BOUQUET_EXTENT.bottom;
    const half = BOUQUET_EXTENT.halfWidth * kx * scale;
    assert.ok(v.y <= top && v.y + v.h >= bottom && v.x <= -half && v.x + v.w >= half, `the whole bouquet is in the frame (scale ${scale}, width ${kx}, spike ${spike})`);
    assert.ok((bottom - top) / v.h >= 0.75, `the bouquet fills most of the frame's height (scale ${scale})`);
  }
  for (const e of catalog.extras) if (e.image) assert.ok(existsSync(join(process.cwd(), "public", e.image)), `picture for ${e.id} is missing`);
}

console.log("builder: all checks passed");
