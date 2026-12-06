# UI Contract: Interaction patterns

This contract sits between the two existing UI contracts. It says which component does which
job, how pages are shaped, and how the interface is worded and formatted.

| Layer      | Document                                       | Answers                                                   |
| ---------- | ---------------------------------------------- | --------------------------------------------------------- |
| Foundation | [component-contract.md](component-contract.md) | Tokens, density, primitives, the lint ratchet             |
| Patterns   | this contract                                  | Which component does which job, page shape, copy, formats |
| Screens    | [household-contract.md](household-contract.md) | What each screen shows and does                           |

A screen rule may narrow a pattern rule. It may not contradict one unless the exception is
recorded here with its reason.

Every rule has a stable ID. Issues, pull requests and reviews cite the ID instead of restating
the rule. A rule marked **[enforced]** names the check that guards it.

## 1. Principles

- **P1 Kiosk first.** The family screens are read at arm's length, by children, often with one
  hand busy. Size, contrast and wording are judged there first; admin inherits the same floor.
- **P2 One component per job.** A job (choose one of a few options, turn an item on or off, move
  between sections) has one component and one look across the product.
- **P3 One name per thing.** A concept has one word in each language, used in navigation, page
  titles, buttons and messages alike.
- **P4 State is visible and textual.** Every state a person acts on is shown with text; colour,
  position and icons support it and never carry it alone.
- **P5 Household words, not system words.** Internal names (routes, jobs, timestamps, file
  formats) stay out of household and admin copy unless the page is explicitly technical.

## 2. Type

- **Y-1** Every screen uses one sans family, Inter, self-hosted from `@fontsource/inter` so each
  device renders the same face without a network request. Serif and display faces are not used.
  Monospace is reserved for code, identifiers, hashes and fixed-width grids; times use the sans
  family with tabular figures. The printed daily briefing keeps its own JetBrains Mono, which the
  server renderer bundles. **[enforced: `ui-policy/typeface` rejects `font-serif` and
  `font-display` in `src/client`]**

## 3. Changing this contract

- A new interaction pattern, or an exception to a rule, is added here first, with its reason, in
  the same pull request that introduces it.
- A UI pull request names the rule IDs it applies or changes in its description.
- A rule marked **[enforced]** lands together with its check and with every call site already
  compliant; there is no exception list.
