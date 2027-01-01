# Nimbra — revenue analytics dashboard

A code-level reproduction of the **Nimbra** SaaS revenue analytics dashboard
shown in the Code & Chill reel, rebuilt from the live demo's own pages and
data (`demo.codeandchill.store/nimbra`). No design-tool mockups, no stub
pages — every screen in the sidebar is a working page with the demo's real
numbers.

## Run

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000
# then visit http://localhost:8000
```

## What's inside

A hash-routed single-page app with 15 real screens:

| Route | Screen |
| --- | --- |
| `#/` | Overview — $48,785 MRR hero (stacked area by plan, MRR/New/Churned tabs with hover tooltips), KPI cards, trial funnel, revenue by plan, at-risk clinics, live activity, trials by channel, Road-to-$60k goal ring |
| `#/funnels/trial` | Visit-to-paid funnel: 5 steps (48k → 1.8k, 3.83%), channel chips, last-period ghost bars, click-a-step detail with per-channel kept rates, biggest-leak card, by-channel table (Referrals 5.09% … Paid 2.70%) |
| `#/campaigns`, `#/campaigns/results` | Board (Draft/Scheduled/Live/Done) and Results (per-campaign funnels, quarter totals, revenue bars, clickable table) |
| `#/cohorts` | 12×M1–M12 retention matrix for 1,731 clinics, weighted-average row, click-a-row trace chart + reading card (Feb 2026: −1.4 pts), Revenue mode, CSV export |
| `#/insights` | 5 rule-based insight cards with metrics and working actions/dismiss |
| `#/users` | 664 people at 212 clinics, paged table, click a person to open their clinic |
| `#/accounts/all`, `#/accounts/risk` | 212-clinic dataset (Solo 66 / Practice 84 / Group 26 / Enterprise 9, October MRR exactly $48,785) with usage sparklines; At-risk view with 24 reason cards |
| `#/segments`, `#/segments/new`, `#/segments/sg1` | 6 saved segments with live counts, a working rule builder (live preview, save/edit), segment detail pages |
| `#/reports`, `#/reports/builder/rp3` | 7 saved reports with schedules; builder with metric/group/schedule preview (rp3 = October trials by channel, 297) |
| `#/activity` | 140 streaming events grouped Today/Yesterday, category filters, load-more |
| `#/integrations` | 6 connected + 3 available tools, record counts, retry/connect actions |
| `#/automations`, `#/automations/au1` | 6 workflows with run stats, on/off toggles, step-flow detail |
| `#/teams` | 10 people in 4 teams + working invite form |
| `#/settings` | Workspace/company settings; goal + currency feed the Overview ring, persisted locally |
| `#/billing` | Scale plan, usage meters, payment method |

### Signature interaction

The sidebar's sliding pill replicates the reel's `src/motion.ts` exactly:
the leading edge tweens in **0.36s power3.out**, the trailing edge follows in
**0.55s power3.inOut** (down → lead bottom/trailing top, up → lead top/
trailing bottom), implemented in vanilla rAF so it works offline.

### Extras

- Account drawer (click any clinic) with health trend, reasons and recent
  events; notifications panel; ⌘K search (filters tables, Enter jumps to a
  section); theme-glow accents; CSV exports on Overview/Funnels/Cohorts/
  Segments; settings and custom segments/reports persist in `localStorage`.

## Files

- `index.html` — markup for all pages + inline SVG icon sprite
- `style.css` — frosted-glass theme (dark navy + aurora glows, glass cards)
- `app.js` — router, slide-pill motion, canvas charts, datasets, all interactions
