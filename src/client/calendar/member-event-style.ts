import type { CSSProperties } from "react";
import type { MemberColorKey } from "../../shared";

export type MemberEventStyle = CSSProperties & {
  "--member-event-background"?: string;
  "--member-event-bar"?: string;
  "--member-event-halo"?: string;
};

function memberColour(key: MemberColorKey): string {
  return `var(--color-member-${key}-500)`;
}

function tint(key: MemberColorKey, percent: number): string {
  return `color-mix(in oklch, ${memberColour(key)} ${percent}%, var(--member-mix-ground))`;
}

/** A soft glow in the ground colour behind the text, so it reads over the stripes. */
const HALO = [3, 3, 6, 8].map((blur) => `0 0 ${blur}px var(--member-mix-ground)`).join(", ");

/**
 * The fill and the right-edge member bar of an event (pattern contract M-1): one member, that
 * member's tint; several, diagonal stripes of every member's tint with a halo on the text; nobody,
 * the neutral surface the `member-event-surface` class falls back to. The bar has one segment per
 * member, top to bottom, in each member's own colour.
 *
 * `stripe` is the width of one stripe in pixels: wider on the roomy Home agenda than in the
 * calendar grid.
 */
export function memberEventStyle(
  colorKeys: readonly MemberColorKey[],
  { stripe = 18 }: { stripe?: number } = {}
): MemberEventStyle {
  const uniqueKeys = [...new Set(colorKeys)];
  if (uniqueKeys.length === 0) return {};

  const segment = 100 / uniqueKeys.length;
  const bar = `linear-gradient(to bottom, ${uniqueKeys
    .map((key, index) => `${memberColour(key)} ${index * segment}% ${(index + 1) * segment}%`)
    .join(", ")})`;

  if (uniqueKeys.length === 1) {
    return { "--member-event-background": tint(uniqueKeys[0], 22), "--member-event-bar": bar };
  }

  const stripes = uniqueKeys
    .map((key, index) => `${tint(key, 26)} ${index * stripe}px ${(index + 1) * stripe}px`)
    .join(", ");
  return {
    "--member-event-background": `repeating-linear-gradient(135deg, ${stripes})`,
    "--member-event-bar": bar,
    "--member-event-halo": HALO,
  };
}

/**
 * The background band of a long event in the week view (pattern contract M-5): thin diagonal
 * stripes of each owner's colour over the grid, and a top edge in the first owner's colour;
 * grey when nobody owns it.
 */
export function longEventStyle(colorKeys: readonly MemberColorKey[]): {
  backgroundImage: string;
  borderTop: string;
} {
  const colours = [...new Set(colorKeys)].map(memberColour);
  const inks = colours.length > 0 ? colours : ["var(--color-muted-foreground)"];
  const stripes = inks
    .map(
      (ink, index) =>
        // eslint-disable-next-line ui-policy/debt -- The gaps between member-token stripes let the grid show through.
        `color-mix(in oklch, ${ink} 16%, transparent) ${index * 12}px ${index * 12 + 6}px, ` +
        `transparent ${index * 12 + 6}px ${(index + 1) * 12}px`
    )
    .join(", ");
  return {
    backgroundImage: `repeating-linear-gradient(135deg, ${stripes})`,
    borderTop: `2px solid color-mix(in oklch, ${inks[0]} 55%, var(--color-card))`,
  };
}
