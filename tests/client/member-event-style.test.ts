import { describe, expect, it } from "vitest";
import { longEventStyle, memberEventStyle } from "@/calendar/member-event-style";

describe("memberEventStyle", () => {
  it("keeps unassigned events neutral", () => {
    expect(memberEventStyle([])).toEqual({});
  });

  it("fills one member's event with their tint and a one-segment bar, with no halo", () => {
    expect(memberEventStyle(["pink"])).toEqual({
      "--member-event-background":
        "color-mix(in oklch, var(--color-member-pink-500) 22%, var(--member-mix-ground))",
      "--member-event-bar": "linear-gradient(to bottom, var(--color-member-pink-500) 0% 100%)",
    });
  });

  it("stripes a shared event with every member's tint, a halo, and one bar segment each", () => {
    const style = memberEventStyle(["pink", "blue", "pink"]);
    expect(style["--member-event-background"]).toBe(
      "repeating-linear-gradient(135deg, " +
        "color-mix(in oklch, var(--color-member-pink-500) 26%, var(--member-mix-ground)) 0px 18px, " +
        "color-mix(in oklch, var(--color-member-blue-500) 26%, var(--member-mix-ground)) 18px 36px)"
    );
    expect(style["--member-event-bar"]).toBe(
      "linear-gradient(to bottom, var(--color-member-pink-500) 0% 50%, " +
        "var(--color-member-blue-500) 50% 100%)"
    );
    expect(style["--member-event-halo"]).toContain("var(--member-mix-ground)");
  });

  it("takes a wider stripe where there is room for it", () => {
    expect(
      memberEventStyle(["pink", "blue"], { stripe: 28 })["--member-event-background"]
    ).toContain("28px 56px");
  });
});

describe("longEventStyle", () => {
  it("stripes the band with each owner's colour and edges it with the first", () => {
    const style = longEventStyle(["pink", "blue", "pink"]);
    expect(style.backgroundImage).toBe(
      "repeating-linear-gradient(135deg, " +
        "color-mix(in oklch, var(--color-member-pink-500) 16%, transparent) 0px 6px, transparent 6px 12px, " +
        "color-mix(in oklch, var(--color-member-blue-500) 16%, transparent) 12px 18px, transparent 18px 24px)"
    );
    expect(style.borderTop).toBe(
      "2px solid color-mix(in oklch, var(--color-member-pink-500) 55%, var(--color-card))"
    );
  });

  it("is grey when nobody owns the event", () => {
    expect(longEventStyle([]).backgroundImage).toContain("var(--color-muted-foreground)");
  });
});
