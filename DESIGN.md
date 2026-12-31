---
world: zulhaco-pill-app
approved: 2026-12-23
replaces: zulhaco-minimal-app (2026-12-19)
---

# Zulhaco design system: pill app

Approved by the founders on 23 December 2026 (it replaces the 19 December look). The client account (after sign-in),
the staff admin and the Android admin app are one product and look the same: soft white cards on the panel colour,
big bold titles, round icon buttons, pill chips and a floating charcoal pill nav bar. Approved mockups: project files
`redesign-2026-12/`. Read this before any UI work.

**Home pages (approved 30 Dec 2026).** The Group page speaks for all four divisions equally, from the hero down
(`components/site/GroupHero.jsx`: one picture per division, then the tagline). A division page speaks only for itself; all four use
`components/world/DivisionHome.jsx`. "What we offer" is picture cards with a name only (`OfferCards`); each opens a service page
with its products, sample pictures and Order buttons (`components/site/Products.jsx`). Real product photos appear in one bento
grid per page; website pictures everywhere else, never presented as our work. "Our story" is never public. On phones: `py-16`
sections, at most five work pictures, and a footer of logo, call, email, three links and the legal line.

**Easy to use (31 Dec 2026).** "Sign in" is in view on every public page; signed in, it becomes the customer's picture and first
name with a green dot (`components/shell/useMe.js` asks `/api/account/me`). The phone menu opens with the account: signed in or not,
and what to do. On phones the request button and WhatsApp stay at the bottom of the screen until the page's own closing button.
Every place that asks for a request says no account is needed. "What we offer" is slim cards on phones only. The footer carries the
logo of the division whose page it is.

**Our work (31 Dec 2026).** Finished work is written in Settings > Our work (`components/admin/work`, collection `portfolio`) and every
field shows on the public pages (`components/site/WorkPage.jsx`): cover, name, kind, text, customer, month, all pictures. Each
piece has its own page at `/portfolio/<name>` on its division's address, with a button to request something like it. The admin's preview
uses the public card (`WorkCard`), so change both by changing it once. Rules are in `lib/core/work.js`. "Show it on the home page" puts
a piece before the home page's own pictures and first in the list.

The public pages are a normal company website, not an app (founders, 23 Dec 2026; mockups
`redesign-2026-12/public-v2/`): a sticky header (logo, Home · Services · About · Our work · Contact, Sign in, Request a
quote; a menu on phones), a charcoal footer with company details, and open full-width sections (`components/site/web.jsx`:
`Band`, `Heading`) separated by colour and thin lines, not cards. A division's own address (prints.zulhacogroup.com) has its own menu: Home · Services · Our
work · Contact · Zulhaco Group. No pill nav bar on public pages. The homepage says
what the company does and leads to `/services`, which sends visitors to the four divisions. Forms and the quote
wizard may keep a card surface.

## Non-negotiables

- **Colours:** only the approved Zulhaco colour system in `app/tokens.css` (Group, Prints, Multimedia, Apparel, Aid,
  each light and dark). Never add a hex value in a component; use the Tailwind roles below.
- **Group colours (27 Dec 2026):** charcoal with a soft blue. Buttons are charcoal (`bg-primary`); the blue marks icons,
  figures and links (`text-primary` and `mark`, `link`). On the deep colour use the light blue (`--c-band-accent`).
- **Logo:** `components/shell/WorldLogo.jsx`, chosen by the space around it. Centred with room above and below
  (sign-in, error pages): `shape="stacked"`, 104px or taller. From the left edge of a bar or document: the horizontal
  logo, 40px or taller (56px in print); never centred, its weight is on the left. Too tight for either (side rail,
  phones under 380px): `shape="symbol"`. One logo per view. Lists of divisions use `DIVISION_ICON`, not the logo.
  `onBand` on the deep colour. Printed documents use `public/brand/logo-*.svg`.
- **Font:** Inter only, self-hosted. **Icons:** Phosphor fill only (`lib/icons.js`).
- **Division worlds:** entering a division recolours everything (`data-world`).
- **No charts** until the founders ask for one. Show figures with a unit and one plain comparison line.
- **Honest content:** no invented ratings, counts, clients, testimonials or photos. Missing photos become colour tiles
  with an icon. AI images are never presented as real work.

## Surfaces

| Role | Tailwind | Use |
| --- | --- | --- |
| Canvas | `bg-canvas` | Background of every app screen (light: the world's panel colour; dark: page colour) |
| Card | `bg-card` + `rounded-card` (24px) + `shadow-sm` (soft, wide, tinted with `--c-deep`) | All content. No borders. Never nest cards. |
| Row | `rounded-row` (20px) | List items |
| Hero card | `bg-band text-on-band rounded-hero` (28px) | At most one per screen: the most important thing (main figure in 40px bold) |
| Nav surface | `.nav-surface`, current item `.nav-on`, others `.nav-idle` | The floating pill nav bar and the rail |
| Selected chip | `.chip-on` (charcoal; near-white in dark mode) | Tabs, segmented links, filter and hub chips |
| Primary action | `bg-primary text-on-primary`, full pill | One per screen area |
| Quiet action | `variant="ghost"` or `.btn-quiet` (`.btn-quiet-band` on the dark card) | See-through pill with a thin line. Every action has at least this outline: never plain words. Links inside text are underlined |
| Icon tile | `bg-tint text-primary`, rounded square (a third of its size) | Icon holders in rows and tiles |
| Round button | 44px `bg-card shadow-sm` circle | Search, bell, back, menu at the top of a screen |
| Status | `success`, `warning`, `danger`, `info` | A dot and a coloured word (no fill), never colour alone |

## Type (Inter, fixed sizes inside the app)

Screen title 28–40px bold, −0.035em (30px on phones) · section title 19px bold · body 14–15px · small 12.5–13px ·
figures 28–40px bold, tabular numbers, naira kobo in 50% opacity. Buttons 50px, semibold, full pill. Only the public
Home hero may use a larger display size.
No kicker/eyebrow labels above headings.

## Layout

- Phone first. 16px screen padding (24px desktop), 12px between cards, 44px minimum touch targets.
- Public website: see above (`components/shell/SiteChrome.jsx`). Everything below is the signed-in app.
- Phone: logo with round buttons on top, then the big title; the floating pill nav bar (`components/shell/PillNav.jsx`)
  16px from the screen edges. The current tab is a light pill with icon and name, the others icons only, the main
  action a round primary button. Tablet and desktop: a charcoal pill rail; the current section is a light pill.
  One shell component per audience in `components/shell`. The Android app (`lib/ui/kit.dart`) mirrors these sizes.
- Lists are rows on phones; desktop admin may use a table when comparing columns matters.
- Quick tasks open in a bottom sheet (phone) or popover/side panel (desktop), never clipped by the viewport.
- Tabs, filters and the opened item live in the URL.

## Motion

The founders asked for more movement on 28 Dec 2026 (this replaces the earlier "state changes only" rule). Each movement
says what happened, is short, and slows down as it arrives. Android twin: `lib/ui/motion.dart`.

- A page opens: title, then its blocks, 420ms, 50ms apart. Lists (`.rows-in`, `.jobs-table`): rows 30ms apart, first eight.
- The page's one big amount counts up (`CountMoney`); screen readers get the figure itself.
- Pressed things give a little (`.press`, buttons). Sheets, side panels and messages leave faster than they came.
- Progress fills up to the job's step; a finished action gets `.done-mark`; a wrong password shakes the form.
- Public pages: sections come in as they scroll into view, in CSS only; without support they are simply there.
- The scanner (`ScanCamera.jsx`, "Scanner" in `app/globals.css`; Android `lib/screens/scan_box.dart`): a light passes down
  the frame while it looks, the corners close in on the code, then turn green or red. Transform and opacity only.
- Never move a parent of something fixed to the screen (fade it), and use `backwards`, not `both`.
- `prefers-reduced-motion` turns all of it off. Nothing moves in print.

## Building blocks

**Money.** Write every amount with `naira()` from `lib/format.js` (`koboText()` for an amount kept in kobo, `naira2()` where
columns must line up): commas always, and both kobo digits when there are any (₦23,004,756.75, ₦45,000). Never round to whole
naira on screen. Type every amount in `components/ui/MoneyInput.jsx`: commas appear while typing and it hands back plain text
with the exact kobo; `big` is the large box for a form's one main amount; in Settings use `Naira` from
`components/admin/settings/parts.jsx`. `tests/money-format.test.mjs` fails when a page does it its own way. The app has the
same: `naira()` in `lib/core/format.dart` and `MoneyBox` in `lib/ui/forms.dart`.

`components/ui/app.jsx`: `PageHeader` (round back button above the title), `Card`, `HeroCard`, `Section`, `Row`/`RowList`, `QuickActions`, `Figure`,
`StatTile`, `StatusPill`, `StepTracker`, `Segmented`, `FilterChips`, `StickyBar`, `TileGrid`, `IconCircle`.
`components/ui/core.jsx`, `forms.jsx`, `overlay.jsx` hold buttons, inputs and overlays. Reuse before adding.

## Emails
- Words live in `lib/core/email-letters.js`, the look in `lib/core/email-design.js`; send with `sendLetter` from `lib/email.js`. Never write email HTML in a route.
- **One design for light and dark.** Mail apps recolour emails, so the logo and division colour are inside the top picture (`public/brand/email`, drawn by `scripts/email-pictures.mjs`), the letter sets no background, lines are mid-tone and only the button puts words on colour (with a border).
- Each division writes from its own address (`prints@…`); accounts and the Group write from `contact@`.
- Links that set a password, confirm an email or sign in open our own pages (`lib/account-links.js`), never Firebase's.
- **Emails people write** (`personalHtml`): division picture on top of a new email, never on an answer; under both, a card with the division's mark, the writer's name and position, address and phone. Same light and dark rules.
- A new email needs its letter there, a line in `tests/email-letters.test.mjs` and no directors' names.

## Pattern sources (for reference only; their colours and fonts are not used)

23 Dec 2026: a gadget-shop app (green, white and navy cards) and a Metrics/Teams/Calendar app (soft cards, big titles,
round icon buttons, pill chips and the floating dark pill nav bar the founders chose). Earlier sources:

Finance dashboard with floating rail (admin desktop) · banking app balance card, round actions, row list (client and
phone layout) · shipping app order card with step tracker (jobs, tracking) · project app with centre "+"
· booking dashboard pill filters and one-action rows (admin lists) · consulting site hero and three short cards (public
Home only).
