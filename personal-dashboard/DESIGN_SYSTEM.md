# Nimbra Design System — reverse-engineered

Extracted from the live demo (`demo.codeandchill.store/nimbra`) by inspecting its
rendered pages, data and motion, then mirrored in `style.css` / `index.html`.
This file is the `skillUi`-style inventory: tokens, components and motion spec.

## Color tokens (`:root` in style.css)

| Token | Value | Use |
|---|---|---|
| `--bg` | `#050d1a` | app background (dark navy) |
| `--text` | `#eaf2ff` | primary text |
| `--muted` | `#8ea3c0` | secondary text |
| `--faint` | `#5d7597` | tertiary text / hints |
| `--line` | `rgba(147,183,255,.10)` | borders |
| `--line-soft` | `rgba(255,255,255,.05)` | soft borders |
| `--glass` | `linear-gradient(180deg, rgba(255,255,255,.05), rgba(255,255,255,.018))` | card surface |
| `--glass-strong` | `linear-gradient(180deg, rgba(20,40,68,.94), rgba(11,24,44,.96))` | menus / drawer |
| `--green` / `--green-t` | `#34d399` / `#3dd68c` | positive / growth |
| `--red` | `#f87171` | negative / risk |
| `--amber` | `#fbbf24` | warning |
| `--glow-a/b/c` | `rgba(37,99,235,.30)` / `rgba(14,116,144,.22)` / `rgba(29,78,216,.15)` | ambient background glows |

Accent themes via `data-accent` on `<html>`: `blue` (default), `teal`, `violet`, `gold` (C58: warm dark + gold borders/glows, inspired by reference screenshot).

## Typography

- Font stack: `'Inter Variable','Inter',-apple-system,'Segoe UI',sans-serif`
  (loaded from `cdn.jsdelivr.net/npm/@fontsource-variable/inter`).
- Tabular figures for all money/percent metrics.

## Shape & surface

- `--radius: 16px` base card radius; scale in use: 6px / 7px / 9px / 12px / 16px,
  pills at 99px / 999px, dots at 50%.
- Frosted-glass cards: translucent gradient fill + 1px light border + backdrop blur.
- Ambient radial glows behind the app shell (blue → teal → indigo).

## Component inventory (213 distinct classes in index.html)

- **Shell**: sidebar with sliding pill indicator, topbar (breadcrumb, search,
  notifications panel, "New" menu), main content column.
- **Navigation**: 15 sidebar items with count badges (e.g. Insights 5, At-risk 24),
  sliding pill (see Motion).
- **Data display**: KPI cards, hero MRR panel with canvas chart, plan-mix bars,
  tables (accounts, users, campaigns, segments, activity, teams), cohort heatmap
  matrix, funnel steps with conversion ticks, progress rings (Road to $60k).
- **Forms/builders**: segment rule builder (live match count), report builder
  (live preview), settings form, billing usage meters.
- **Overlays**: account drawer (right slide-over), menus/popovers, toast stack.
- **Feedback**: state chips (Live/Scheduled/Draft/Done, health dots), trend arrows.

## Motion spec — sidebar slide pill (from demo `src/motion.ts`)

- Direction-aware: moving **down**, the leading (bottom) edge arrives first and
  the trailing (top) edge follows; moving **up**, mirrored.
- Lead edge: **0.36s** `power3.out` — Trailing edge: **0.55s** `power3.inOut`.
- In-flight retarget kills the running tween (`killTweensOf`) before starting the new one.
- Vanilla JS implementation in `app.js` (`slidePill`, rAF): lead edge easeOutCubic
  0.36s, trail edge easeInOutCubic 0.55s.

## Data contracts

- All datasets are the demo's canonical figures (encoded in `app.js`):
  MRR $48,785 (plans Solo $5,478 / Practice $17,500 / Group $12,781 / Enterprise $13,026),
  212 clinics (185 paying), funnel visit→paid 3.83%, etc.
- Persistence keys: `nimbra.segments.v1`, `nimbra.reports.v1`, `nimbra.settings.v1`.
