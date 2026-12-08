/** Corpus loader (trap-sweep probe).
 * PROBE RESULT (Constitution XIV, revised): a first pass used `readFileSync` at module init,
 * mirroring `../render/theme.ts`'s font-loading pattern — it type-checked and passed under
 * `vitest`, but FAILED closed the moment it ran from the actual built `dist/server/index.js`
 * bundle (`tests/integration/daily-briefing-catchup-e2e.test.ts`, the only test that boots the
 * REAL built entrypoint): `scripts/build-server.mjs`'s main server bundle has no asset-copy step
 * (unlike the SEPARATE small render-only bundle, which copies `render/fonts/* ` alongside itself
 * for exactly this reason) — a same-directory `readFileSync` at runtime found nothing next to the
 * bundled JS.
 * Fix: static `import x from "./y.json"` instead. esbuild's DEFAULT loader for `.json` files
 * parses and INLINES the content directly into the JS bundle at build time — no on-disk file to
 * ship or copy, so the main server bundle carries the corpora with zero build-script changes
 * (`scripts/build-server.mjs` is outside this module's touch-set). Type-checking the import needs no
 * `resolveJsonModule` change to the shared `tsconfig.server.json` (also outside this module's
 * touch-set): `./json-modules.d.ts`'s ambient `declare module "*.json"` covers it instead. Each
 * corpus's real shape is asserted by an explicit `as Type[]` cast here, exactly mirroring v1's own
 * `require("./x.json") as Type[]` (`content-corpora.ts`).
 */
import type {
  AnimalFactEntry,
  PhonicsWordEntry,
  NumberFactEntry,
  RiddleEntry,
  TextEntry,
  TriviaEntry,
  VocabularyEntry,
  WordSearchCorpusShape,
  WordSearchDifficulty,
  WouldYouRatherEntry,
} from "./types";
import type { CorpusLanguage } from "./block-types";

import jokesJson from "./jokes.json";
import riddlesEnJson from "./riddles.json";
import riddlesEsJson from "./riddles.es.json";
import triviaQuestionsEnJson from "./trivia-questions.json";
import triviaQuestionsEsJson from "./trivia-questions.es.json";
import vocabularyEntriesEnJson from "./vocabulary-entries.json";
import vocabularyEntriesEsJson from "./vocabulary-entries.es.json";
import animalFactsEnJson from "./animal-facts.json";
import animalFactsEsJson from "./animal-facts.es.json";
import numberFactsEnJson from "./number-facts.json";
import numberFactsEsJson from "./number-facts.es.json";
import drawingPromptsEnJson from "./drawing-prompts.json";
import drawingPromptsEsJson from "./drawing-prompts.es.json";
import wouldYouRathersEnJson from "./would-you-rathers.json";
import wouldYouRathersEsJson from "./would-you-rathers.es.json";
import wordSearchCorpusEnJson from "./word-search-corpus.json";
import wordSearchCorpusEsJson from "./word-search-corpus.es.json";
import phonicsWordsJson from "./phonics-words.json";

// ── EN-only corpora ──────────────────────────────────────────────────────────
export const dadJokesCorpus = jokesJson as TextEntry[];
export const phonicsCorpus = phonicsWordsJson as PhonicsWordEntry[];

// ── EN + ES corpora (INV-06: language variant = the `.es.json` sibling) ─────────────
export const triviaCorpus: Record<CorpusLanguage, TriviaEntry[]> = {
  en: triviaQuestionsEnJson as TriviaEntry[],
  es: triviaQuestionsEsJson as TriviaEntry[],
};
export const vocabularyCorpus: Record<CorpusLanguage, VocabularyEntry[]> = {
  en: vocabularyEntriesEnJson as VocabularyEntry[],
  es: vocabularyEntriesEsJson as VocabularyEntry[],
};
export const animalFactsCorpus: Record<CorpusLanguage, AnimalFactEntry[]> = {
  en: animalFactsEnJson as AnimalFactEntry[],
  es: animalFactsEsJson as AnimalFactEntry[],
};
export const numberFactsCorpus: Record<CorpusLanguage, NumberFactEntry[]> = {
  en: numberFactsEnJson as NumberFactEntry[],
  es: numberFactsEsJson as NumberFactEntry[],
};
export const drawingPromptsCorpus: Record<CorpusLanguage, TextEntry[]> = {
  en: drawingPromptsEnJson as TextEntry[],
  es: drawingPromptsEsJson as TextEntry[],
};
export const riddlesCorpus: Record<CorpusLanguage, RiddleEntry[]> = {
  en: riddlesEnJson as RiddleEntry[],
  es: riddlesEsJson as RiddleEntry[],
};
export const wouldYouRathersCorpus: Record<CorpusLanguage, WouldYouRatherEntry[]> = {
  en: wouldYouRathersEnJson as WouldYouRatherEntry[],
  es: wouldYouRathersEsJson as WouldYouRatherEntry[],
};

// ── Word search (v1 `word-search-corpus.ts` port — same `pools`-only accessor) ──────────────────
const wordSearchRaw: Record<CorpusLanguage, WordSearchCorpusShape> = {
  en: wordSearchCorpusEnJson as WordSearchCorpusShape,
  es: wordSearchCorpusEsJson as WordSearchCorpusShape,
};

/** Pool of the `en` (default) or `es` word list; `es` words are accent-folded A-Z, no ñ. */
export function getWordSearchPool(
  difficulty: WordSearchDifficulty,
  language: CorpusLanguage = "en"
): string[] {
  return wordSearchRaw[language].pools[difficulty] ?? [];
}
