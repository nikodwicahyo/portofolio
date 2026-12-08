# Design direction

Derived from the shipped site (src/index.css tokens, tailwind.config.js).
This file records the identity that already exists; changes to it are
brand decisions, not cleanup.

## Identity

Monochrome portfolio for a full-stack developer and AI engineer.
Reading this as: personal portfolio for hiring visitors and recruiters,
in a quiet neutral system, dial ENERGY 1 / RHYTHM 2 / MOTION 2.

- ENERGY 1: the work (projects, experience, certificates) is the focal
  point, so chrome stays calm and near-monochrome.
- RHYTHM 2: sections vary by job (hero split, about grid, experience
  timeline, tabbed showcase, contact split) but share one spacing scale.
- MOTION 2: scroll reveals (AOS) and the hero cascade guide attention on
  arrival; nothing loops except loading indicators, and
  `prefers-reduced-motion` disables all of it (index.css).

## Palette

Two themes over one neutral ramp. No hue accent: emphasis comes from
value contrast (primary vs secondary vs muted), which keeps both themes
honest without a color system to maintain.

| Token | Dark | Light | Role |
|---|---|---|---|
| --bg | #09090b | #fafafa | page |
| --surface / --elevated | #131316 / #18181b | #ffffff | cards |
| --sidebar | #0f0f12 | #f4f4f5 | dashboard rail |
| --primary | #fafafa | #18181b | headings, key text |
| --secondary | #a1a1aa | #52525b | body text |
| --muted | #8a8a94 | #6e6e76 | supporting text, AA on every surface |
| --faint | #85858f | #64646c | tertiary text, AA on every surface |
| --focus | #fafafa | #18181b | focus ring, solid in both themes |
| --status | #34d399 | #059669 | availability dot only, paired with text |
| --danger | #f87171 | #b91c1c | errors |

Borders and soft fills are white/black alpha steps (`--edge`,
`--soft`), so they work over any surface in either theme.

## Typography

Inter (self-hosted variable, latin subset) for everything, including
MUI (forced in index.css). Reason: one neutral reading face with a
single 48 kB file; headings get weight, not a display font. Body text
never below 12px; labels that were 10px are 12px minimum.

## Motifs and dose caps

- Blueprint grid (32px, --grid at about 3% opacity) plus one soft top
  glow (`--glow`). This is the identity motif: an engineer graph-paper
  field. It is decoration with a written reason, so it stays.
- Glass (backdrop blur) only on modal overlays, one at a time.
  Cards, tab bars, and buttons stay solid.
- Status dots only where they mark a real state, always paired with
  text, never pulsing.
- Radius: controls md/lg, cards xl/2xl, pills reserved for chips,
  badges, and the round avatar. Not every element is a pill.
- Shadows: image and modal elevation only. Cards lift with border
  color and a 1px translate, not shadow.

## Rules for new work

- Every number on screen comes from Supabase or a named cache
  (projects, certificates, experience months). Unknown counts render
  as an ellipsis placeholder, never a guessed 0.
- Every interactive element works by keyboard (Enter/Space, Escape
  closes menus and dialogs, focus returns to the trigger) and shows
  the solid --focus ring. Targets are at least 44px.
- Sections size to content with dvh units, never 100vh slabs.
- Breakpoints sit where content breaks: single column, then two,
  then the full grid. Verify 320px, 768px, and 1440px before shipping.
- No em dashes in user-facing copy. Use a colon, comma, or period.
