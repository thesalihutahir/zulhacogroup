---
world: zulhaco-minimal-app
approved: 2026-12-19
---

# Zulhaco design system: minimal app

Approved by the founders on 19 December 2026. The public site, the client account and the staff admin are one product
and must look like one calm app, not a website. Read this before any UI work.

## Non-negotiables

- **Colours:** only the approved Zulhaco colour system in `app/tokens.css` (Group, Prints, Multimedia, Apparel, Aid,
  each light and dark). Never add a hex value in a component; use the Tailwind roles below.
- **Font:** Inter only, self-hosted. **Icons:** Phosphor fill only (`lib/icons.js`).
- **Division worlds:** entering a division recolours everything (`data-world`).
- **No charts** until the founders ask for one. Show figures with a unit and one plain comparison line.
- **Honest content:** no invented ratings, counts, clients, testimonials or photos. Missing photos become colour tiles
  with an icon. AI images are never presented as real work.

## Surfaces

| Role | Tailwind | Use |
| --- | --- | --- |
| Canvas | `bg-canvas` | Background of every app screen (light: the world's panel colour; dark: page colour) |
| Card | `bg-card` + `rounded-card` (20px) + `shadow-sm` | All content. No borders. Never nest cards. |
| Row | `rounded-row` (16px) | List items |
| Hero card | `bg-band text-on-band rounded-hero` (24px) | At most one per screen: the most important thing |
| Primary action | `bg-primary text-on-primary`, full pill | One per screen area |
| Soft / icon circle | `bg-tint` | Secondary buttons, icon holders |
| Status | `success`, `warning`, `danger`, `info` | Word plus dot, never colour alone |

## Type (Inter, fixed sizes inside the app)

Screen title 24px semibold · section title 17px semibold · body 15–16px · small 13px · figures 28–40px semibold,
tabular numbers, naira kobo in 50% opacity. Only the public Home hero may use a fluid display size.
No kicker/eyebrow labels above headings.

## Layout

- Phone first. 16px screen padding (24px desktop), 12px between cards, 44px minimum touch targets.
- Phone: top bar + bottom tab bar (raised centre action). Desktop: floating rail (admin and account) or slim top bar
  (public). One shell component per audience in `components/shell`.
- Lists are rows on phones; desktop admin may use a table when comparing columns matters.
- Quick tasks open in a bottom sheet (phone) or popover/side panel (desktop), never clipped by the viewport.
- Tabs, filters and the opened item live in the URL.

## Motion

150–250ms, state changes only (sheets, tabs, pressed buttons). No scroll reveals, count-ups or staggered page loads.
`prefers-reduced-motion` is respected globally.

## Building blocks

`components/ui/app.jsx`: `PageHeader`, `Card`, `HeroCard`, `Section`, `Row`/`RowList`, `QuickActions`, `Figure`,
`StatTile`, `StatusPill`, `StepTracker`, `Segmented`, `FilterChips`, `StickyBar`, `TileGrid`, `IconCircle`.
`components/ui/core.jsx`, `forms.jsx`, `overlay.jsx` hold buttons, inputs and overlays. Reuse before adding.

## Pattern sources (for reference only; their colours and fonts are not used)

Finance dashboard with floating rail (admin desktop) · banking app balance card, round actions, row list (client and
phone layout) · shipping app order card with step tracker (jobs, tracking) · project app with centre "+" (bottom bar)
· booking dashboard pill filters and one-action rows (admin lists) · consulting site hero and three short cards (public
Home only).
