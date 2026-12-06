# ADR-068 — UI pattern contract and one self-hosted typeface

- **Status**: accepted (2026-12-06)
- **Context**: the component contract fixes tokens, density and primitives, and the household
  contract fixes what each screen does. Nothing fixed which component solves a recurring job, so
  each screen solved the same job its own way. The theme also named four font families (Inter,
  Outfit, Gelasio, JetBrains Mono) without serving any of them: every device fell back to its own
  system faces, so the kiosk tablet, a phone and a desktop each showed a different mix of sans,
  serif and monospace.

## Decision

- A third UI contract, [docs/ui/pattern-contract.md](../../ui/pattern-contract.md), records
  interaction patterns as rules with stable IDs. A rule enters the contract in the same change
  that makes every call site comply, together with its check when it can be checked.
- The client serves one family, Inter, from the `@fontsource/inter` package (SIL Open Font
  License 1.1), bundled by Vite and loaded from the same origin. Only the Latin and Latin
  Extended subsets in weights 400, 500, 600 and 700 are imported. Serif and display faces are
  removed; times use Inter with tabular figures.
- The printed briefing keeps JetBrains Mono in the server renderer; it is part of the slip's
  fixed-width layout and is not a screen face.

## Consequences

- Every device renders the same type, offline included, at the cost of the font files in the
  client bundle.
- `ui-policy/typeface` fails the lint on `font-serif` or `font-display` in client code.
- The access-gate page served before the client loads keeps the system font stack.
