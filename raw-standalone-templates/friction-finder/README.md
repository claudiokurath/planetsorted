# Handoff: The Friction Finder — SOR7ED

## Overview

**The Friction Finder** (Category: Mind, Slug: `friction-finder`) diagnoses ADHD / neurodivergent task paralysis across four invisible walls and delivers one tailored 2-minute micro-step plus a 3-step unblocking protocol:

1. **Missing Information** (*The Fog Wall*) — missing fact, link, or definition of done
2. **Emotional Overwhelm** (*The Dread Wall*) — nervous system freeze from stakes, judgement, or guilt
3. **Too Many Steps** (*The Mountain Wall*) — a hidden project disguised as one to-do item
4. **Dopamine Deficit** (*The Flatline Wall*) — clear task, zero chemical reward for starting

## Files in This Package

- `logic.ts` — Deterministic TypeScript diagnostic engine (`DIAGNOSTIC_QUESTIONS`, `FRICTION_TYPE_META`, `diagnoseTaskFriction`). Uses the exact 4 diagnostic questions from the Notion Workshop database and generates the diagnosis, 2-minute micro-step, 3-step protocol, and WhatsApp-ready protocol card. Ready to drop into `lib/friction-finder/logic.ts`.
- `index.html` — Complete, zero-dependency single-file interactive prototype styled in the live SOR7ED visual identity (monochrome `#000000` ground, hairline white borders, `#FFBA2E` gold accent, Anton + Jost + JetBrains Mono). Includes the 4-question flow, 2-minute starter timer, checkable protocol steps, one-click WhatsApp copy, and a local Haunted List with friction pattern stats.

## Wiring into Planet Sorted

1. Port `logic.ts` into `lib/friction-finder/logic.ts`.
2. Add `'friction-finder': '/friction-finder'` to `STANDALONE_ROUTES` (and `'/embed/friction-finder'` to `INTERACTIVE_TOOL_ROUTES`) in `lib/standaloneRoutes.ts`.
3. Optionally persist diagnosed sessions in Supabase so logged-in members keep their Haunted List across devices.
