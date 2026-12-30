# Nimbra — Revenue Analytics Dashboard (reel clone)

A faithful recreation of the **Nimbra** template dashboard from the Instagram reel by
[@_code_and_chill_](https://www.instagram.com/reel/DffBnb2vlUn/). Like the reel, it's a
multi-page app tour with the signature **animated sliding-pill sidebar navigation**
(reimplemented from the `motion.ts` shown in the video: leading edge eases out fast,
trailing edge follows — GSAP `power3.out` 0.36s / `power3.inOut` 0.55s), count-up numbers,
chart draw-ins and staggered page transitions.

## Pages (the reel tour)
- **Overview** — MRR stacked chart (MRR/New/Churned tabs), KPI cards with sparklines and
  the 10% retention ring, Trial-to-paid funnel, Revenue by plan, Clinics at risk table,
  Live activity, Trials by channel, Road to $60k MRR
- **Funnels** — saved funnels list (Visit to paid, Onboarding, Practice to Group, Recall
  campaign), channel filter chips, big funnel bars with hatched "last period" ghost
  (toggleable), click a step for its detail card
- **Campaigns** — Board/Results tabs with sliding underline: kanban board
  (Draft/Scheduled/Live/Done) and a results view with the campaign funnel, attributed
  revenue card and revenue-by-campaign bars
- **Cohorts** — Month 1/6/12 retention cards, strongest-start card, and the
  "Clinics still paying" heatmap (Clinics/Revenue toggle, click a row to trace, CSV export)
- Other sidebar sections open a themed placeholder page (they're not part of the reel tour)

Search (⌘K) filters the at-risk clinics table; Export downloads the October revenue data.

## Run it
```bash
cd personal-dashboard
python3 -m http.server 8000
```
Then open `http://localhost:8000`.

## Files
| File | Description |
| --- | --- |
| `index.html` | SPA structure: sidebar with sliding pill, topbar, all page sections |
| `style.css` | Frosted-glass theme, page/board/heatmap styles, responsive rules |
| `app.js` | Demo data, slide-pill animation, canvas charts, page logic |
