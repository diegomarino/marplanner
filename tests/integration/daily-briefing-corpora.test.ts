import { describe, expect, it } from "vitest";
import {
  animalFactsCorpus,
  CORPUS_BLOCK_TYPES,
  corpusLanguagesFor,
  dadJokesCorpus,
  drawingPromptsCorpus,
  fisherYates,
  getWordSearchPool,
  hashSeed,
  isCorpusBackedBlockType,
  isCorpusLanguageAvailable,
  isKnownBlockType,
  numberFactsCorpus,
  riddlesCorpus,
  triviaCorpus,
  vocabularyCorpus,
  withSeededMathRandom,
  wouldYouRathersCorpus,
} from "../../src/server/modules/daily-briefing/corpora/index";

/** docs/features/daily-briefing.md (trap-sweep row): loader
 * shapes/counts, deterministic seeded selection, ES-variant resolution for the 4 translated
 * corpora, riddles EN-only (v1 policy), and corpus-availability-map correctness — the exact
 * surface `../settings.ts` and the future block generators depend on.
 */
describe("daily-briefing corpora", () => {
  describe("loader shapes and counts (v1 study parity)", () => {
    it("jokes: 549 entries, each a TextEntry", () => {
      expect(dadJokesCorpus).toHaveLength(549);
      expect(dadJokesCorpus[0]).toHaveProperty("text");
      expect(typeof dadJokesCorpus[0].text).toBe("string");
    });

    it("trivia: 758 entries", () => {
      expect(triviaCorpus.en).toHaveLength(758);
      for (const difficulty of ["easy", "medium", "hard"]) {
        expect(
          triviaCorpus.en.filter((entry) => entry.difficulty === difficulty).length
        ).toBeGreaterThan(100);
      }
      // Answer options need the same review as questions (the original cocktail bug).
      expect(JSON.stringify(triviaCorpus.en)).not.toMatch(
        /Sex on the Beach|Pablo Escobar|Dead Space|Resident Evil 3|Herero genocide/i
      );
      expect(triviaCorpus.en[0]).toMatchObject({
        question: expect.any(String),
        correctAnswer: expect.any(String),
        options: expect.any(Array),
        difficulty: expect.stringMatching(/^(easy|medium|hard)$/),
        category: expect.any(String),
      });
    });

    it("trivia (es): every answer is one of its options and each difficulty is populated", () => {
      expect(triviaCorpus.es.length).toBeGreaterThan(500);
      for (const difficulty of ["easy", "medium", "hard"]) {
        expect(
          triviaCorpus.es.filter((entry) => entry.difficulty === difficulty).length
        ).toBeGreaterThan(100);
      }
      for (const entry of triviaCorpus.es) {
        expect(entry.options).toContain(entry.correctAnswer);
        expect(new Set(entry.options).size).toBe(entry.options.length);
      }
      expect(new Set(triviaCorpus.es.map((entry) => entry.question)).size).toBe(
        triviaCorpus.es.length
      );
    });

    it("vocabulary: 359 entries (en), 398 entries (es)", () => {
      expect(vocabularyCorpus.en).toHaveLength(359);
      expect(vocabularyCorpus.es).toHaveLength(398);
      for (const language of ["en", "es"] as const) {
        for (const level of ["L1", "L2", "L3", "L4"]) {
          expect(
            vocabularyCorpus[language].filter((entry) => entry.level === level).length
          ).toBeGreaterThan(50);
        }
      }
      expect(JSON.stringify(vocabularyCorpus.en)).not.toMatch(
        /Abducting children|Eyes Wide Shut|use drugs|sexual conduct|the murderer/i
      );
      expect(vocabularyCorpus.en[0]).toMatchObject({
        word: expect.any(String),
        level: expect.stringMatching(/^L[1-4]$/),
      });
    });

    it("vocabulary (es): ample unique words per level, Spanish types, stressed-syllable pronunciation", () => {
      const entries = vocabularyCorpus.es;
      expect(new Set(entries.map((entry) => entry.word)).size).toBe(entries.length);
      for (const level of ["L1", "L2", "L3", "L4"]) {
        expect(entries.filter((entry) => entry.level === level).length).toBeGreaterThanOrEqual(98);
      }
      for (const entry of entries) {
        expect(["sustantivo", "adjetivo", "verbo", "adverbio"]).toContain(entry.type);
        expect(entry.definition.length).toBeGreaterThan(10);
        expect(entry.example).toEqual(expect.any(String));
        // "ma-ri-PO-sa": syllables joined by hyphens, exactly one stressed syllable in capitals.
        const syllables = (entry.pronunciation ?? "").split("-");
        expect(syllables.filter((syllable) => /^[A-ZÑ]+$/.test(syllable))).toHaveLength(1);
        expect(syllables.join("").toLowerCase()).toMatch(/^[a-zñ]+$/);
      }
    });

    it("animal facts: 460 entries (en), 460 entries (es)", () => {
      expect(animalFactsCorpus.en).toHaveLength(460);
      expect(animalFactsCorpus.es).toHaveLength(460);
    });

    it("number facts: 363 entries (en), 363 entries (es)", () => {
      expect(numberFactsCorpus.en).toHaveLength(363);
      expect(numberFactsCorpus.es).toHaveLength(363);
    });

    it("drawing prompts: 363 entries (en), 363 entries (es)", () => {
      expect(drawingPromptsCorpus.en).toHaveLength(363);
      expect(drawingPromptsCorpus.es).toHaveLength(363);
    });

    it("would-you-rathers: 188 entries (en), 188 entries (es)", () => {
      expect(wouldYouRathersCorpus.en).toHaveLength(188);
      expect(wouldYouRathersCorpus.es).toHaveLength(188);
    });

    it("riddles: non-empty EN and ES corpora with the same entry shape", () => {
      for (const language of ["en", "es"] as const) {
        expect(riddlesCorpus[language].length).toBeGreaterThan(0);
        expect(riddlesCorpus[language][0]).toMatchObject({
          question: expect.any(String),
          answer: expect.any(String),
          difficulty: expect.stringMatching(/^(easy|medium|hard)$/),
        });
        expect(Object.keys(riddlesCorpus[language][0])).toEqual([
          "question",
          "answer",
          "difficulty",
        ]);
      }
    });

    it("word-search pools: non-empty for every difficulty", () => {
      for (const [difficulty, minLength, maxLength] of [
        ["easy", 3, 5],
        ["medium", 4, 7],
        ["hard", 5, 10],
      ] as const) {
        const pool = getWordSearchPool(difficulty);
        // The hardest profile samples 70 candidates before placement.
        expect(
          pool.filter((word) => word.length >= minLength && word.length <= maxLength).length
        ).toBeGreaterThan(70);
        for (const word of ["analingus", "blowjob", "dildo", "meth", "porn", "xanax"]) {
          expect(pool).not.toContain(word);
        }
      }
    });
  });

  describe("deterministic seeded selection (research D7)", () => {
    it("hashSeed is a pure function: same input -> same output, always", () => {
      const a = hashSeed("2026-09-08|joke");
      const b = hashSeed("2026-09-08|joke");
      expect(a).toBe(b);
    });

    /** v1-verified golden vectors (batch-B): self-consistency checks alone can't
     * detect algorithm drift from v1 (e.g. a mulberry32 constant or the SHA-1 offset changing
     * while staying internally consistent) — these pin the EXACT v1 output for fixed inputs, so
     * such drift fails loudly instead of surviving.
     */
    it("hashSeed matches v1's exact SHA-1-derived output for known inputs", () => {
      expect(hashSeed("2026-09-08|joke")).toBe(68940901);
      expect(hashSeed("2026-09-08")).toBe(2022378160);
    });

    it("fisherYates matches v1's exact mulberry32-driven permutation for a known seed", () => {
      expect(fisherYates(["a", "b", "c", "d", "e"], hashSeed("2026-09-08"))).toEqual([
        "d",
        "e",
        "b",
        "c",
        "a",
      ]);
    });

    it("the SAME seed selects the SAME corpus entry twice", () => {
      const seed = hashSeed("2026-09-08|joke");
      const idxA = seed % dadJokesCorpus.length;
      const idxB = hashSeed("2026-09-08|joke") % dadJokesCorpus.length;
      expect(idxA).toBe(idxB);
      expect(dadJokesCorpus[idxA]).toBe(dadJokesCorpus[idxB]);
    });

    it("a DIFFERENT date generally selects a different entry", () => {
      const idxDay1 = hashSeed("2026-09-08|joke") % dadJokesCorpus.length;
      const idxDay2 = hashSeed("2026-09-09|joke") % dadJokesCorpus.length;
      // Not a mathematical guarantee (a hash collision on the modulus is possible), but a
      // 549-entry pool makes an accidental collision on ANY two adjacent-day probes vanishingly
      // unlikely — if this ever flakes, the recipe (not the test) is the first suspect.
      expect(idxDay1).not.toBe(idxDay2);
    });

    it("fisherYates is deterministic for a fixed seed and is an actual permutation", () => {
      const items = ["a", "b", "c", "d", "e"];
      const seed = hashSeed("2026-09-08");
      const shuffledA = fisherYates(items, seed);
      const shuffledB = fisherYates(items, seed);
      expect(shuffledA).toEqual(shuffledB);
      expect([...shuffledA].sort()).toEqual([...items].sort());
    });

    it("withSeededMathRandom confines the patch: Math.random is restored after, even on throw", () => {
      const original = Math.random;
      const seenInside: number[] = [];
      withSeededMathRandom(hashSeed("seed-a"), () => {
        seenInside.push(Math.random());
      });
      expect(Math.random).toBe(original);

      expect(() =>
        withSeededMathRandom(hashSeed("seed-b"), () => {
          throw new Error("boom");
        })
      ).toThrow("boom");
      expect(Math.random).toBe(original);
    });

    it("withSeededMathRandom is itself deterministic for a fixed seed", () => {
      const draw = (seed: number) => withSeededMathRandom(seed, () => Math.random());
      const seed = hashSeed("2026-09-08|member-1|wordSearch|easy|placement");
      expect(draw(seed)).toBe(draw(seed));
    });
  });

  describe("ES-variant resolution (INV-06, the 4 translated corpora)", () => {
    it.each([
      ["animalFact", animalFactsCorpus] as const,
      ["numberFact", numberFactsCorpus] as const,
      ["drawingPrompt", drawingPromptsCorpus] as const,
      ["wouldYouRather", wouldYouRathersCorpus] as const,
    ])("%s: en and es siblings both resolve and are structurally aligned", (_type, corpus) => {
      expect(corpus.en.length).toBeGreaterThan(0);
      expect(corpus.es.length).toBe(corpus.en.length);
      // Same index in each language variant addresses the "same slot" (a fixed seed picks the
      // same index regardless of which language variant is loaded at generation time).
      expect(typeof corpus.en[0]).toBe(typeof corpus.es[0]);
    });
  });

  describe("corpus-availability map (FR-008/FR-009)", () => {
    it("riddles ship in en and es", () => {
      expect(corpusLanguagesFor("riddle")).toEqual(["en", "es"]);
      expect(isCorpusLanguageAvailable("riddle", "en")).toBe(true);
      expect(isCorpusLanguageAvailable("riddle", "es")).toBe(true);
    });

    it("trivia accepts both en and es", () => {
      expect(corpusLanguagesFor("trivia")).toEqual(["en", "es"]);
    });

    it("the 5 Spanish-capable corpora accept both en and es", () => {
      for (const type of [
        "animalFact",
        "numberFact",
        "drawingPrompt",
        "wouldYouRather",
        "wordOfDay",
      ] as const) {
        expect(isCorpusLanguageAvailable(type, "en")).toBe(true);
        expect(isCorpusLanguageAvailable(type, "es")).toBe(true);
      }
    });

    /** (batch-B): table-drive the FULL corpus-backed-type x language matrix against a
     * hardcoded expected table (not derived from `corpusLanguagesFor`, which would make this
     * tautological) — a per-cell mutation of `CORPUS_LANGUAGE_AVAILABILITY` (e.g. dadJoke
     * silently gaining `es`) fails exactly the one affected cell instead of surviving the
     * looser spot-checks below.
     */
    const EXPECTED_CORPUS_AVAILABILITY: Record<
      (typeof CORPUS_BLOCK_TYPES)[number],
      { en: boolean; es: boolean }
    > = {
      dadJoke: { en: true, es: false },
      wordOfDay: { en: true, es: true },
      animalFact: { en: true, es: true },
      numberFact: { en: true, es: true },
      trivia: { en: true, es: true },
      riddle: { en: true, es: true },
      phonics: { en: true, es: false },
      wouldYouRather: { en: true, es: true },
      wordSearch: { en: true, es: true },
      drawingPrompt: { en: true, es: true },
    };

    it.each(
      Object.entries(EXPECTED_CORPUS_AVAILABILITY).flatMap(([type, { en, es }]) => [
        [type, "en", en] as const,
        [type, "es", es] as const,
      ])
    )("%s + %s -> available:%s", (type, language, expected) => {
      expect(isCorpusLanguageAvailable(type, language)).toBe(expected);
    });

    it("a non-corpus block type (e.g. message) never accepts a language override (FR-008)", () => {
      expect(isCorpusBackedBlockType("message")).toBe(false);
      expect(isCorpusLanguageAvailable("message", "en")).toBe(false);
      expect(isCorpusLanguageAvailable("message", "es")).toBe(false);
    });

    it("an unknown block type never accepts a language override", () => {
      expect(isCorpusLanguageAvailable("not-a-real-type", "en")).toBe(false);
    });

    it("every CORPUS_BLOCK_TYPE is a known block type", () => {
      for (const type of CORPUS_BLOCK_TYPES) {
        expect(isKnownBlockType(type)).toBe(true);
      }
    });

    it("isKnownBlockType recognizes all 21 registry types and rejects garbage", () => {
      expect(isKnownBlockType("shotgun")).toBe(true);
      expect(isKnownBlockType("streakText")).toBe(true);
      expect(isKnownBlockType("weatherText")).toBe(true);
      expect(isKnownBlockType("onThisDay")).toBe(true);
      expect(isKnownBlockType("not-a-real-type")).toBe(false);
      expect(isKnownBlockType(42)).toBe(false);
    });
  });
});
