#!/usr/bin/env node
/** Rebuilds the word-search corpus pools from the Datamuse API.
 *
 *   node tools/build-word-search-corpus.mjs --language es [--cache <dir>]
 *
 * Writes `word-search-corpus.es.json` (or `word-search-corpus.json` for `--language en`) in
 * `src/server/modules/daily-briefing/corpora/`. Same shape as the English file: source,
 * filters, thresholds, pools, allWithFrequency.
 *
 * Spanish (`es`): Datamuse `v=es`, queried by two-letter prefix (`sp=ca*`, max 1000 each) so
 * the candidate list is wider than 26 prefix queries would give. Letters are folded to the
 * grid alphabet A-Z: accents and diaeresis are dropped (á→a, ü→u), as word searches
 * traditionally do. Words with ñ are excluded: folding would change the word (año→ano), and
 * the grid's random filler has no ñ. Then the kid-safe filters in `word-search-blocklist.mjs`
 * apply: a Spanish word is kept only if it is not blocked and not a known English loanword,
 * proper noun or junk token. English uses the same narrow safety policy via BLOCKED_EN.
 */
import { mkdirSync, readFileSync, existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  BLOCKED_EN,
  BLOCKED_ES,
  FUNCTION_WORDS_ES,
  NOT_SPANISH_ES,
  PROPER_NOUNS_ES,
} from "./word-search-blocklist.mjs";

const CORPORA = "src/server/modules/daily-briefing/corpora";
const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const language = opt("language", "en");
if (!["en", "es"].includes(language)) throw new Error("--language must be en or es");
const cacheDir = opt("cache", "");
const MIN = 3;
const MAX = 10;
const THRESHOLDS = { easyTopPercent: 25, mediumNextPercent: 35, hardRemainingPercent: 40 };
const LETTERS = "abcdefghijklmnopqrstuvwxyz".split("");

const pattern = /^[a-z]+$/;
const fold = (w) =>
  language === "es"
    ? w
        .normalize("NFD")
        .replace(/[̀-̈]/g, "") // grave, acute, circumflex, tilde, macron..diaeresis
        .normalize("NFC")
    : w;

async function fetchPrefix(prefix) {
  const cacheFile = cacheDir ? join(cacheDir, `${language}-${prefix}.json`) : "";
  if (cacheFile && existsSync(cacheFile)) return JSON.parse(readFileSync(cacheFile, "utf8"));
  const v = language === "es" ? "&v=es" : "";
  const url = `https://api.datamuse.com/words?sp=${prefix}*&md=f&max=1000${v}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const rows = await res.json();
  if (cacheFile) {
    mkdirSync(cacheDir, { recursive: true });
    writeFileSync(cacheFile, JSON.stringify(rows));
  }
  await new Promise((r) => setTimeout(r, 120));
  return rows;
}

const prefixes = language === "es" ? LETTERS.flatMap((a) => LETTERS.map((b) => a + b)) : LETTERS;
const best = new Map();
for (const prefix of prefixes) {
  for (const row of await fetchPrefix(prefix)) {
    const raw = String(row.word).toLowerCase();
    if (raw.includes("ñ")) continue; // see header: never folded
    const word = fold(raw);
    if (!pattern.test(word) || word.length < MIN || word.length > MAX) continue;
    if ((language === "en" ? BLOCKED_EN : BLOCKED_ES).has(word)) continue;
    if (language === "es") {
      if (NOT_SPANISH_ES.has(word) || PROPER_NOUNS_ES.has(word) || FUNCTION_WORDS_ES.has(word))
        continue;
      if (!/[aeiou]/.test(word)) continue; // junk token / abbreviation
      if (/(.)\1\1/.test(word)) continue;
    }
    const tag = (row.tags ?? []).find((t) => t.startsWith("f:"));
    const frequency = tag ? Number(tag.slice(2)) : 0;
    if (!(frequency > 0)) continue;
    // Folding can merge two spellings (más/mas): keep the more frequent reading.
    if (!best.has(word) || best.get(word) < frequency) best.set(word, frequency);
  }
}

// Spanish: only the most frequent words are reviewed for kid-safety; the long tail of the
// Datamuse list is names, typos, loanwords and rare terms nobody can vet by eye.
const MAX_WORDS = language === "es" ? Number(opt("max-words", "2600")) : Infinity;
const all = [...best].sort((a, b) => b[1] - a[1]).slice(0, MAX_WORDS);
const easyEnd = Math.floor((all.length * THRESHOLDS.easyTopPercent) / 100);
const mediumEnd = easyEnd + Math.floor((all.length * THRESHOLDS.mediumNextPercent) / 100);
const corpus = {
  source: {
    name: "Datamuse API",
    urlPattern:
      language === "es"
        ? "https://api.datamuse.com/words?sp=<two letters>*&md=f&max=1000&v=es"
        : "https://api.datamuse.com/words?sp=<letter>*&md=f&max=1000",
    generatedAt: new Date().toISOString(),
    language,
  },
  filters: {
    pattern: "^[a-z]+$",
    minLength: MIN,
    maxLength: MAX,
    ...(language === "es" ? { maxWords: MAX_WORDS } : {}),
    ...(language === "es"
      ? {
          letters:
            "accents and diaeresis folded to A-Z (á→a, ü→u); words with ñ excluded (never folded: año→ano)",
          kidSafe:
            "blocklist of profanity/insults, slurs, sexual terms, drugs/alcohol and graphic violence, plus proper nouns, English loanwords and junk tokens (tools/word-search-blocklist.mjs); function words (articles, prepositions, pronouns) skipped; only the most frequent maxWords candidates kept",
        }
      : {}),
  },
  thresholds: THRESHOLDS,
  pools: {
    easy: all.slice(0, easyEnd).map(([w]) => w),
    medium: all.slice(easyEnd, mediumEnd).map(([w]) => w),
    hard: all.slice(mediumEnd).map(([w]) => w),
  },
  allWithFrequency: all.map(([word, frequency]) => ({ word, freq: frequency })),
};
const out = join(
  CORPORA,
  language === "es" ? "word-search-corpus.es.json" : "word-search-corpus.json"
);
writeFileSync(out, JSON.stringify(corpus, null, 2) + "\n");
console.log(
  `${out}: ${all.length} words (easy ${corpus.pools.easy.length}, medium ${corpus.pools.medium.length}, hard ${corpus.pools.hard.length})`
);
