import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";

const cases = [
  {
    language: "en",
    blocked: ["meth", "analingus", "disembowel", "bloodbath", "beaner"],
    retained: [
      "grow",
      "grave",
      "graveyard",
      "grief",
      "grieve",
      "fertility",
      "ferment",
      "diabetes",
      "anesthesia",
      "glute",
      "gladiator",
      "commando",
      "communism",
      "divorce",
      "escort",
      "consort",
      "bleed",
    ],
  },
  {
    language: "es",
    blocked: ["sexo", "porno", "cocaina", "mierda"],
    retained: [
      "politica",
      "gobierno",
      "presidente",
      "alcalde",
      "voto",
      "boda",
      "esposa",
      "marido",
      "novia",
      "pareja",
      "templo",
      "oracion",
      "guerra",
      "enfermedad",
      "muerte",
    ],
  },
];

for (const { language, blocked, retained } of cases) {
  test(`word-search builder excludes adult ${language} words and retains neutral vocabulary offline`, () => {
    const root = mkdtempSync(join(tmpdir(), "word-search-corpus-"));
    try {
      const cache = join(root, "cache");
      mkdirSync(cache);
      mkdirSync(join(root, "src/server/modules/daily-briefing/corpora"), { recursive: true });
      const letters = [..."abcdefghijklmnopqrstuvwxyz"];
      const prefixes =
        language === "es" ? letters.flatMap((a) => letters.map((b) => a + b)) : letters;
      const candidates = [...blocked, ...retained].map((word, index) => ({
        word,
        tags: [`f:${100 - index}`],
      }));
      for (const prefix of prefixes) {
        writeFileSync(
          join(cache, `${language}-${prefix}.json`),
          JSON.stringify(candidates.filter(({ word }) => word.startsWith(prefix)))
        );
      }
      const result = spawnSync(
        process.execPath,
        [resolve("tools/build-word-search-corpus.mjs"), "--language", language, "--cache", cache],
        { cwd: root, encoding: "utf8", timeout: 10000 }
      );
      assert.equal(result.status, 0, result.stderr);
      const file = `word-search-corpus${language === "es" ? ".es" : ""}.json`;
      const corpus = JSON.parse(
        readFileSync(join(root, "src/server/modules/daily-briefing/corpora", file))
      );
      const pools = Object.values(corpus.pools).flat();
      assert.deepEqual([...pools].sort(), [...retained].sort());
      assert.deepEqual(
        corpus.allWithFrequency.map(({ word }) => word).sort(),
        [...retained].sort()
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
}
