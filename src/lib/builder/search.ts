import type { BuilderCatalog, FlowerColour, FlowerKind } from "./catalog";

/**
 * Flower search for the builder, in English, Bangla or Banglish (Bangla typed in English
 * letters): "red rose", "লাল গোলাপ" and "lal golap" all find red roses, and small spelling
 * differences ("gulap", "shurjomukhi", "jarbera") still match. Also holds the Bangla names
 * the Bangla page shows.
 */

interface Words { bn: string; aliases: string[] }

/** Flowers: Bangla name, then every spelling a customer might type. */
const KIND_WORDS: Record<string, Words & { noteBn?: string }> = {
  rose: { bn: "গোলাপ", noteBn: "কমপক্ষে ১০টি; র‍্যাপ ও বানানো সহ", aliases: ["rose", "roses", "golap", "golaap", "gulap", "golab", "গোলাপ", "রোজ"] },
  "premium-rose": { bn: "প্রিমিয়াম গোলাপ", noteBn: "ইমপোর্টেড, বড় ফুল, যেকোনো সংখ্যায়", aliases: ["premium", "imported", "chinese", "china", "rose", "golap", "gulap", "চাইনিজ", "প্রিমিয়াম", "ইমপোর্টেড", "গোলাপ"] },
  lily: { bn: "লিলি", noteBn: "প্রতিটি ডালে ৩টি বা বেশি ফুল আর কুঁড়ি; র‍্যাপ ও বানানো সহ", aliases: ["lily", "lilies", "lili", "lilly", "লিলি"] },
  gerbera: { bn: "জারবেরা", aliases: ["gerbera", "gerberas", "jarbera", "jerbera", "zarbera", "gerbara", "জারবেরা", "গারবেরা"] },
  sunflower: { bn: "সূর্যমুখী", aliases: ["sunflower", "sunflowers", "surjomukhi", "shurjomukhi", "surzomukhi", "surjamukhi", "sun", "সূর্যমুখী", "সূর্যমুখি"] },
  gladiolus: { bn: "গ্লাডিওলাস", aliases: ["gladiolus", "gladioli", "gladiolas", "gladiola", "gladious", "গ্লাডিওলাস", "গ্ল্যাডিওলাস"] },
  carnation: { bn: "কার্নেশন", aliases: ["carnation", "carnations", "karnesan", "karnation", "carnesan", "কার্নেশন"] },
  lisianthus: { bn: "লিসিয়ানথাস", aliases: ["lisianthus", "lisianthas", "lisiantus", "lisi", "লিসিয়ানথাস", "লিসিয়ান্থাস"] },
  orchid: { bn: "অর্কিড", aliases: ["orchid", "orchids", "orkid", "arkid", "orchit", "অর্কিড"] },
};

/** Colours, keyed by the catalogue label in lower case. */
const COLOUR_WORDS: Record<string, Words> = {
  red: { bn: "লাল", aliases: ["red", "lal", "laal", "লাল", "রেড"] },
  pink: { bn: "গোলাপি", aliases: ["pink", "golapi", "gulapi", "golapee", "গোলাপি", "পিংক"] },
  blush: { bn: "হালকা গোলাপি", aliases: ["blush", "lightpink", "halkagolapi", "baby pink", "babypink", "হালকাগোলাপি", "ব্লাশ"] },
  "light pink": { bn: "হালকা গোলাপি", aliases: ["lightpink", "halkagolapi", "babypink", "হালকাগোলাপি"] },
  white: { bn: "সাদা", aliases: ["white", "sada", "shada", "saada", "সাদা", "হোয়াইট"] },
  peach: { bn: "পিচ", aliases: ["peach", "pich", "পিচ", "পীচ"] },
  yellow: { bn: "হলুদ", aliases: ["yellow", "holud", "hlud", "holod", "হলুদ", "ইয়েলো"] },
  stargazer: { bn: "স্টারগেজার", aliases: ["stargazer", "star", "স্টারগেজার"] },
  orange: { bn: "কমলা", aliases: ["orange", "komola", "kamala", "komla", "কমলা", "অরেঞ্জ"] },
  "salmon pink": { bn: "স্যামন গোলাপি", aliases: ["salmon", "স্যামন"] },
  purple: { bn: "বেগুনি", aliases: ["purple", "beguni", "violet", "begoni", "বেগুনি", "পার্পল"] },
};

/** Finishing touches, found by search and shown on their own tab. */
const OTHER_WORDS: Record<string, string[]> = {
  "babys-breath": ["babysbreath", "baby", "breath", "gypsophila", "jipsi", "বেবিসব্রেথ", "জিপসোফিলা"],
  leaves: ["leaves", "leaf", "green", "pata", "patha", "সবুজ", "পাতা"],
  keychain: ["keychain", "keyring", "chabi", "চাবি", "কিচেইন"],
  "crochet-rose": ["crochet", "krus", "kurush", "handmade", "ক্রুশ", "হাতেবানানো", "rose", "golap", "গোলাপ"],
  "crochet-sunflower": ["crochet", "krus", "kurush", "handmade", "ক্রুশ", "হাতেবানানো", "sunflower", "surjomukhi", "সূর্যমুখী"],
  "crochet-lily": ["crochet", "krus", "kurush", "handmade", "ক্রুশ", "হাতেবানানো", "lily", "lili", "লিলি"],
};

/** Words that say nothing about which flower ("flower", "ful", "er") and are skipped. */
const FILLERS = new Set(["flower", "flowers", "ful", "phul", "fool", "ফুল", "er", "and", "with", "a", "the", "o", "ar", "আর", "এর", "stem", "stems", "bouquet", "tora", "তোড়া"]);

/** Banglish spellings brought to one form: "shurjomukhi" and "surzomukhi" both read "surjomuki". */
export function normLatin(word: string): string {
  return word.toLowerCase()
    .replace(/[^a-z]/g, "")
    .replace(/sh/g, "s").replace(/z/g, "j").replace(/ph/g, "f")
    .replace(/([bdgkt])h/g, "$1").replace(/ee/g, "i").replace(/oo/g, "u").replace(/aa/g, "a")
    .replace(/(.)\1+/g, "$1");
}

/** Bangla with its long and short vowel signs treated alike, and the nasal dot dropped. */
export function normBangla(word: string): string {
  return word.replace(/[\s‌‍'’.,-]/g, "").replace(/ী/g, "ি").replace(/ূ/g, "ু").replace(/ঁ/g, "").replace(/\u09df/g, "\u09af\u09bc");
}

const isBangla = (s: string) => /[ঀ-৿]/.test(s);
const norm = (s: string) => (isBangla(s) ? normBangla(s) : normLatin(s));

/** Letters to change to turn a into b, stopping early once over the limit. */
function distance(a: string, b: string, limit: number): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (Math.min(...row) > limit) return limit + 1;
    prev = row;
  }
  return prev[b.length];
}

/** How well a typed word fits a list of spellings: 3 exact, 2 the start of one, 1 close, 0 no. */
function fit(word: string, aliases: readonly string[]): number {
  let best = 0;
  for (const raw of aliases) {
    const a = norm(raw);
    if (!a) continue;
    if (a === word) return 3;
    if (word.length >= 2 && a.startsWith(word)) best = Math.max(best, 2);
    else if (!isBangla(word) && word.length >= 4 && distance(word, a, word.length >= 8 ? 2 : 1) <= (word.length >= 8 ? 2 : 1)) best = Math.max(best, 1);
  }
  return best;
}

/** The query as words to look up; two neighbours joined too, for "light pink" or "baby's breath". */
function queryWords(q: string): string[][] {
  const words = q.trim().split(/\s+/).map(norm).filter((w) => w && !FILLERS.has(w));
  return words.length > 1 ? [words, ...words.slice(1).map((_, i) => [words[i] + words[i + 1]])] : [words];
}

export interface SearchResult {
  /** Flower colours that match, best first. */
  colours: FlowerColour[];
  /** Fillers and extras that match (their ids), shown on the Finishing tab. */
  others: string[];
}

const colourWords = (c: FlowerColour): Words | undefined => COLOUR_WORDS[c.label.toLowerCase()];

/** Everything in the builder that matches what the customer typed. */
export function searchBuilder(catalog: BuilderCatalog, query: string): SearchResult {
  const [words, ...pairs] = queryWords(query);
  if (!words || words.length === 0) return { colours: [], others: [] };

  const kindsOn = catalog.kinds.filter((k) => k.available);
  const scored = catalog.colours.filter((c) => c.available && kindsOn.some((k) => k.id === c.kind)).map((c) => {
    const kind = KIND_WORDS[c.kind]?.aliases ?? [];
    const colour = colourWords(c)?.aliases ?? [];
    const kindName = [catalog.kinds.find((k) => k.id === c.kind)?.name ?? "", ...kind];
    const colourName = [c.label, ...colour];
    let score = 0, kindHit = 0, colourHit = 0, missed = 0;
    for (const w of words) {
      const k = fit(w, kindName), col = fit(w, colourName);
      // A word that fits a flower is read as the flower ("gulap" is a rose), unless it is
      // exactly a colour and only loosely a flower ("golapi" is pink, not a misspelt rose).
      if (k > 0 && (col < 3 || k === 3)) { kindHit = Math.max(kindHit, k); score += k; }
      else if (col > 0) { colourHit = Math.max(colourHit, col); score += col; }
      else missed++;
    }
    for (const [pair] of pairs) {
      const col = fit(pair, colourName);
      if (col === 3) { colourHit = 3; score += 3; missed = Math.max(0, missed - 2); }
    }
    return { c, score, ok: missed === 0 && score > 0, kindHit, colourHit };
  });
  // When the query names a flower, other flowers that only share the colour are left out.
  const namesKind = scored.some((s) => s.ok && s.kindHit === 3);
  // Only the closest matches: an exact "golapi" (pink) does not also list every loosely similar rose.
  const best = Math.max(0, ...scored.filter((s) => s.ok).map((s) => s.score));
  const colours = scored
    .filter((s) => s.ok && s.score >= best - 1 && (!namesKind || s.kindHit > 0))
    .sort((a, b) => b.score - a.score)
    .map((s) => s.c);

  const all = [words.join(""), ...words];
  const others = [...catalog.fillers.filter((f) => f.available).map((f) => f.id), ...catalog.extras.filter((e) => e.available).map((e) => e.id)]
    .filter((id) => {
      const aliases = OTHER_WORDS[id] ?? [id];
      if (id.startsWith("crochet-")) return words.some((w) => fit(w, ["crochet", "krus", "kurush", "handmade", "ক্রুশ", "হাতেবানানো"]) >= 2) && words.every((w) => fit(w, aliases) > 0);
      return all.some((w) => fit(w, aliases) >= 2);
    });
  return { colours, others };
}

/** A flower's name for the page: Bangla on the Bangla page when we have it. */
export function kindName(kind: FlowerKind, locale: "en" | "bn"): string {
  return locale === "bn" ? KIND_WORDS[kind.id]?.bn ?? kind.name : kind.name;
}

export function kindNote(kind: FlowerKind, locale: "en" | "bn"): string | undefined {
  return locale === "bn" ? KIND_WORDS[kind.id]?.noteBn ?? kind.note : kind.note;
}

export function colourName(c: FlowerColour, locale: "en" | "bn"): string {
  return locale === "bn" ? colourWords(c)?.bn ?? c.label : c.label;
}
