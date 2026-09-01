---
name: riscØ
description: White-label NR safety-training platform — riscØ brand instance
colors:
  signal-orange: "#F97316"
  near-black-char: "#120E0A"
  warm-charcoal: "#1C1712"
  umber: "#241C15"
  deep-umber: "#201A14"
  warm-sand: "#A6947F"
  warm-ivory: "#F2EDE7"
  ember-shadow: "#2A2018"
  alert-red: "#EF4444"
typography:
  display:
    fontFamily: "Barlow Condensed, sans-serif"
    fontWeight: 700
    lineHeight: 1.1
  wordmark:
    fontFamily: "Baloo 2, sans-serif"
    fontWeight: 800
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Inter, sans-serif"
    fontWeight: 400
  mono:
    fontFamily: "JetBrains Mono, monospace"
rounded:
  sm: "6px"
  md: "8px"
  lg: "12px"
components:
  button-primary:
    backgroundColor: "{colors.signal-orange}"
    textColor: "{colors.near-black-char}"
    rounded: "{rounded.md}"
    padding: "6px 16px"
  button-primary-hover:
    backgroundColor: "{colors.signal-orange}"
  button-secondary:
    backgroundColor: "{colors.umber}"
    textColor: "{colors.warm-ivory}"
    rounded: "{rounded.md}"
---

# Design System: riscØ

## Overview

**Creative North Star: "The Dashboard Warning Light"**

riscØ is the industrial-hazard read of the shared training-platform codebase: a near-black instrument panel lit by one vivid orange signal, the same visual grammar as a dashboard warning icon rather than a generic "safety shield" SaaS badge. The brand mark literally is that warning light — a segmented gauge ring cut by a diagonal slash — and every primary action on the site inherits its exact orange, so the interface always reads as "this matters, act now" rather than "here is a soft, comfortable dashboard."

The system stays disciplined: orange is reserved for action and identity (buttons, links, the mark, active nav state), never spent on decoration. Everything else recedes into warm near-black neutrals so the one signal color keeps its authority. This is the same underlying product as its sibling brand (SafeTrain, on a separate branch) — only the identity layer changes: a different mark, a different accent hue, the same components and layout underneath.

**Key Characteristics:**
- One committed accent (vivid orange) carrying every interactive/brand moment, never diluted into a rainbow of UI color.
- Warm near-black neutrals throughout instead of cool navy/slate — the palette reads as "scorched metal," not "night mode SaaS."
- The brand mark is a drawn vector (ring + slash, glowing), never the source raster logo files, so it stays crisp at every size and never carries a mismatched background box.

## Colors

A committed color strategy: warm near-black neutrals plus one saturated orange that owns every actionable moment.

### Primary
- **Signal Orange** (`#F97316`): every button, active nav/tab state, link emphasis, focus ring, and the brand mark's gradient core. Also `--chart-1` so the primary metric in any chart matches the brand.

### Neutral
- **Near-Black Char** (`#120E0A`): page background, and (as `--primary-foreground`) the text color printed on top of orange buttons.
- **Warm Charcoal** (`#1C1712`): card, popover, and panel surfaces one step up from the page.
- **Umber** (`#241C15`): secondary-button and badge backgrounds; also the sidebar-accent hover fill.
- **Deep Umber** (`#201A14`): muted surfaces and form-input backgrounds.
- **Ember Shadow** (`#2A2018`): the subtle hover/highlight tint behind menu items (shadcn's `accent` slot) — intentionally low-key so it never competes with Signal Orange.
- **Warm Sand** (`#A6947F`): secondary and placeholder text — a warm-tinted gray (never a true gray) so it still belongs to the palette.
- **Warm Ivory** (`#F2EDE7`): primary text and headings.
- **Alert Red** (`#EF4444`): destructive actions and invalid/error states only.

### Named Rules
**The One Signal Rule.** Signal Orange is the only saturated color used for identity and action. Chart series 2-5 (emerald, blue, purple) exist purely to keep multi-series data legible and are never treated as brand color — don't pull them into buttons, badges, or nav.

**The Warm Neutral Rule.** Every gray in this system is warm-tinted (sampled toward the orange hue), never a true desaturated gray — including secondary text, borders, and scrollbars.

## Typography

**Display Font:** Barlow Condensed (with sans-serif fallback)
**Wordmark Font:** Baloo 2, weight 800 (with sans-serif fallback)
**Body Font:** Inter (with sans-serif fallback)
**Label/Mono Font:** JetBrains Mono

**Character:** A condensed, heavy display face for page headings and stat numbers reads as industrial and urgent; the rounded, extra-bold Baloo 2 is reserved exclusively for the literal "riscØ" logotype, where its heavier bowls carry the slashed-zero wordplay (ris**c** + **Ø** = "risco"); Inter carries everyday UI text without competing with either display voice.

### Hierarchy
- **Display** (Barlow Condensed, 800/black, 4.5–8rem on hero): landing-page hero headline only.
- **Headline** (Barlow Condensed, 700/bold, 2–3rem): section and page titles ("Dashboard", "Cursos", certificate recipient name).
- **Body** (Inter, 400, 0.875–1rem): paragraphs, form labels, nav links.
- **Label/Mono** (JetBrains Mono, 400–500, 0.75rem): certificate IDs, timestamps, metadata captions.

### Named Rules
**The One Wordmark Rule.** Baloo 2 renders the "riscØ" logotype and nothing else. Never use it for a page heading, and never substitute Barlow Condensed for the logotype itself — the two faces are not interchangeable.

## Layout

Existing app shell, unchanged by this rebrand: a `max-w-7xl` centered container on public pages under a sticky top nav; a fixed-width collapsible sidebar (`w-56` / `w-16` collapsed) plus top bar on the admin panel; a two-column split screen (image/brand panel + form) on auth pages. Spacing follows Tailwind's default scale; no new breakpoints or grid system were introduced.

## Elevation & Depth

The system is flat by default — cards and panels are separated by a one-step surface change (background → card) and a 1px warm hairline border, not shadows. The one deliberate exception is the brand mark's glow: a soft orange `drop-shadow` bloom around the ring-and-slash icon, echoing a lit dashboard warning light.

### Named Rules
**The One Glow Rule.** The drop-shadow glow is reserved for the brand mark alone. Buttons, cards, and badges stay flat (a background-color and hairline border) — spreading the glow onto every accent element would cheapen the one place it means something.

## Shapes

Base corner radius is `0.5rem` (`--radius`) across buttons, inputs, and cards — softened rectangles, not sharp or pill-shaped by default. The one distinct geometric signature is the brand mark itself: a segmented circular ring (a gauge, not a solid disc) cut by a single diagonal slash — this ring-and-slash motif is the system's one non-rectangular shape and appears only as the brand mark, never as a generic decorative circle elsewhere.

## Components

### Buttons
- **Shape:** `rounded-md` (8px).
- **Primary:** Signal Orange background, Near-Black Char text, medium/semibold label.
- **Secondary/Ghost:** Umber or transparent background with Warm Ivory text; hover raises to a faint white overlay (`hover:bg-white/5` / `/10`), not a color shift.
- **Hover/Focus:** primary darkens slightly on hover; all interactive elements pick up the Signal Orange focus ring (`--ring`) at 50% opacity via the global `outline-ring/50` base rule.

### Inputs / Fields
- **Style:** Deep Umber background, transparent/hairline border, `rounded-md`.
- **Selection:** selecting text inside a field highlights in Signal Orange with Near-Black Char text (`selection:bg-primary selection:text-primary-foreground`).

### Navigation
- Sticky top nav on public pages, Near-Black Char background at 95% opacity with backdrop blur; active link gets a Signal-Orange-tinted pill (`bg-orange-500/10 text-orange-400`). Admin sidebar mirrors the same active-state treatment.

### Brand Mark (signature component)
A drawn SVG — never the source `logo.jpeg`/`icone.jpeg` rasters — of a segmented ring (`stroke-dasharray` gauge) crossed by a rounded diagonal slash, both stroked in an orange gradient (`#F2660A → #FB923C → #FFCC99`) with a soft orange `drop-shadow` glow. Rendered standalone (no background badge/box) at four sizes (22/30/44/72px) beside the `BrandWordmark` ("riscØ" in Baloo 2) wherever the previous Shield-in-a-box lockup used to live: nav, footer, auth screens, admin sidebar, and the certificate document header.

## Do's and Don'ts

### Do:
- **Do** use the `BrandMark`/`BrandWordmark` components for every brand lockup — never re-embed the source `logo.jpeg`/`icone.jpeg` files in the UI; they exist only as the design reference.
- **Do** keep Signal Orange exclusive to action and identity (buttons, links, active states, the mark) — the One Signal Rule.
- **Do** keep chart series 2-5 on their existing distinct hues (emerald/blue/purple) so multi-series data stays legible; only series 1 follows the brand orange.

### Don't:
- **Don't** apply the brand mark's glow (`drop-shadow`) to buttons, cards, or badges — it is reserved for the mark alone.
- **Don't** recolor the semantic success (emerald) or error (red) states toward orange — they signal state, not brand, and must stay visually distinct from the primary action color.
- **Don't** use Baloo 2 for anything but the literal "riscØ" logotype, and don't use true grays anywhere the palette calls for a warm-tinted neutral instead.
