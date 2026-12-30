# Nimbra — Revenue Analytics Dashboard (reel clone)

A faithful recreation of the **Nimbra** template dashboard shown in the Instagram reel by
[@_code_and_chill_](https://www.instagram.com/reel/DffBnb2vlUn/) — the dark navy
**frosted-glass** SaaS revenue analytics overview, reproduced screen-for-screen from the
reel's demo (same layout, copy, numbers and charts).

## What's on the page
- **Sidebar** — Nimbra brand, sectioned nav (Analytics / Engagement / Operations / Workspace) with badges, and the signed-in user at the bottom
- **Topbar** — breadcrumb, ⌘K search (filters the at-risk table), Live pill, notifications, "+ New"
- **Header** — "Good morning, Amara" with the day summary sentence, Export and "5 new insights" buttons
- **Monthly recurring revenue** — $48,785 hero number with a stacked-area chart by plan (Solo / Practice / Group / Enterprise), MRR/New/Churned tabs and legend
- **KPI cards** — Paying clinics (185), Net revenue retention (110.5% with progress ring), Visit to paid (3.83%), each with delta pills and sparklines
- **Trial-to-paid funnel** — 4 steps with conversion chips and a dashed previous-period ghost; All/Organic/Paid/Referral tabs
- **Revenue by plan** — October MRR distribution bar, per-plan rows and the month's movement strip
- **Clinics at risk** — health-scored table with trend sparklines
- **Live activity** — today's event stream
- **Trials by channel** — current month vs September (grey) bars
- **Road to $60k MRR** — 81% progress ring with Now / Still to add / Growth / On pace stats

## Run it
```bash
cd personal-dashboard
python3 -m http.server 8000
```
Then open `http://localhost:8000`. Tabs on the hero chart and funnel switch the datasets;
Export downloads a JSON of the October revenue data.

## Files
| File | Description |
| --- | --- |
| `index.html` | Page structure (sidebar, topbar, cards) |
| `style.css` | Frosted-glass theme, layout and responsive rules |
| `app.js` | Demo data, canvas charts (hero + sparklines), funnel/tabs/search logic |
