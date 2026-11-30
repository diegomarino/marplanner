/** riddle corpus block (v1 parity port of `blocks/riddle.ts`).
 */
import { hashSeed, riddlesCorpus } from "../corpora";
import type { CorpusBlockType } from "../corpora";
import { resolveCorpusLanguage, type CorpusGenerationContext } from "./context";

const TYPE: CorpusBlockType = "riddle";

/** v1 parity, DELIBERATE contrast with trivia: the answer IS included here (— "riddle
 * (answer in payload, de-emphasized in view, rotated in print)"). the family view renders it
 * inline, de-emphasized; the print render rotates it (out of this module's scope).
 */
export interface RiddleData {
  question: string;
  answer: string;
}

/** v1 seed: `${date}|riddle` (table) — date-only, no memberId (v1 `scope: "shared"`).
 * `params.language` selects the `en`/`es` corpus; the two differ in length and in content
 * (puns do not translate), so the same date can land on unrelated riddles. */
export function generateRiddle(ctx: CorpusGenerationContext): RiddleData {
  const language = resolveCorpusLanguage(TYPE, ctx.params);
  const pool = riddlesCorpus[language];
  const idx = hashSeed(`${ctx.date}|riddle`) % pool.length;
  const entry = pool[idx];
  return { question: entry.question, answer: entry.answer };
}
