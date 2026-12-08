import { describe, expect, it } from "vitest";

import { messages } from "@/i18n/messages";

/** Copy rules over the whole catalogue (pattern contract W-1 and W-5): sentence case in both
 * languages, no em dashes, no "·" chain of more than two facts. */

// Short joining words that stay lower case in a title, in either language.
const JOINERS = new Set(
  "a an and the of to in on or for with by at as de la el los las del y o en con por para un una al e".split(
    " "
  )
);
// Names that are capitalised wherever they appear.
const PROPER_NOUNS = new Set([
  "Marplanner",
  "Kiosk",
  "Africa",
  "Middle",
  "East",
  "África",
  "Oriente",
  "Medio",
]);

/** "Create Member" is Title Case; "Create member", "Feed URL" and "Marplanner Kiosk" are not. */
function isTitleCase(value: string): boolean {
  const words = value
    .replace(/\{[^}]*\}/g, " ")
    .split(/[\s/]+/)
    .filter((word) => /^\p{L}/u.test(word))
    .filter((word) => !JOINERS.has(word.toLowerCase()));
  // Acronyms (UUID, URL, SQL) and proper names say nothing about the case style.
  const styled = words.filter((word) => !/^\p{Lu}+$/u.test(word) && !PROPER_NOUNS.has(word));
  const capitalised = styled.filter((word) => /^\p{Lu}/u.test(word));
  return styled.length >= 2 && capitalised.length === styled.length;
}

const entries = (["en", "es"] as const).flatMap((lang) =>
  Object.entries(messages[lang] as Record<string, string>).map(([key, value]) => ({
    lang,
    key,
    value,
  }))
);

describe("message catalogue copy rules", () => {
  it("spots Title Case and leaves sentence case, acronyms and names alone", () => {
    expect(isTitleCase("Create Member")).toBe(true);
    expect(isTitleCase("Crear Nuevo Miembro")).toBe(true);
    expect(isTitleCase("Create member")).toBe(false);
    expect(isTitleCase("Feed URL")).toBe(false);
    expect(isTitleCase("Marplanner Kiosk")).toBe(false);
    expect(isTitleCase("Africa and the Middle East")).toBe(false);
    expect(isTitleCase("Tasks")).toBe(false);
  });

  it("writes every value in sentence case", () => {
    const offenders = entries.filter(({ value }) => isTitleCase(value));
    expect(offenders.map(({ lang, key, value }) => `${lang} ${key}: ${value}`)).toEqual([]);
  });

  it("uses no em dash (a lone dash for missing data excepted)", () => {
    const offenders = entries.filter(({ value }) => value !== "—" && value.includes("—"));
    expect(offenders.map(({ lang, key, value }) => `${lang} ${key}: ${value}`)).toEqual([]);
  });

  it("chains at most two facts with a middle dot", () => {
    const offenders = entries.filter(({ value }) => (value.match(/ · /g) ?? []).length > 1);
    expect(offenders.map(({ lang, key, value }) => `${lang} ${key}: ${value}`)).toEqual([]);
  });
});
