# תדריך — Israeli politics briefing (web)

Mobile-first Hebrew daily politics briefing. Bright static site with a 7-day date picker (today + 6 days back, Asia/Jerusalem).

## Public phone URL (no Grok / Cursor login)

Prefer GitHub Pages (updates with each `main` deploy):

**https://stavcohen6-ux.github.io/israeli-politics-briefing/**

Fallback mirror: prefer a commit-pinned jsDelivr URL if needed — `@main` on jsDelivr can stay stale for hours. Canonical site is GitHub Pages above.

Pages source: repo **Settings → Pages** → **Build and deployment → Source:** GitHub Actions (`Deploy GitHub Pages` workflow in `.github/workflows/pages.yml`).

## Automatic daily refresh (~07:03 Asia/Jerusalem)

Workflow: `.github/workflows/daily-briefing.yml`

| | |
| --- | --- |
| Schedule | Morning GitHub Actions crons **UTC**: `3 5 * * *` (primary), `13 5 * * *` / `23 5 * * *` (early backups), `33 5 * * *` (30m backup), `3 6 * * *` (late catch-up). Non-:00 minutes + extras mitigate GitHub schedule skips. |
| Local time | Primary **~07:03** in winter (IST, UTC+2); **~08:03** in summer (IDT, UTC+3) — Actions cron is UTC-only. Early backups ~07:13 / ~07:23; 30m backup ~07:33; late catch-up ~08:03. |
| What it does | Ingest last ~24h headlines (RSS / Google News) + that day’s Knesset plenary & public committees (OData) + allowlisted PDF snippets → write `data/YYYY-MM-DD.json` → commit & push `main` → Pages redeploys |
| Manual run | Actions → **Daily briefing refresh** → **Run workflow** (use if the morning file is missing) |

### Secrets (optional but recommended for Hebrew polish)

| Secret | Required? | Purpose |
| --- | --- | --- |
| `CURSOR_API_KEY` | No | After the deterministic JSON is pushed, launch a Cursor Cloud Agent to polish clustering / Hebrew wording on `main`. Create a key at [cursor.com/dashboard](https://cursor.com/dashboard) → API Keys, then **Repo → Settings → Secrets and variables → Actions → New repository secret**. |
| `SKIP_CURSOR_POLISH` | No | Set to `1` to keep deterministic-only output even when `CURSOR_API_KEY` is present. |

Without `CURSOR_API_KEY`, tomorrow’s run still publishes a full briefing (news clusters from headlines + full Knesset block). With the key, a second polish pass may rewrite the same day’s JSON for higher quality.

**Do not** put API key values in git or chat.

Email / Resend (`RESEND_API_KEY`) remains deferred for this Pages site.

## Preview locally

```bash
python3 -m http.server 8000 --bind 127.0.0.1
# open http://127.0.0.1:8000
```

### Generate a briefing locally

Needs network egress to Israeli RSS / Google News / `knesset.gov.il`, Node 22+, and `python3` + `pypdf` for committee PDF text:

```bash
pip install pypdf
node scripts/run-daily.mjs              # Asia/Jerusalem "today"
node scripts/run-daily.mjs --date=2026-12-01
node scripts/run-daily.mjs --dry-run    # print JSON only
```

## Content

Briefings live under `data/YYYY-MM-DD.json`. Missing dates show "אין תדריך לתאריך זה עדיין."

Phone layout (Asia/Jerusalem civil dates):

1. **אתמול** — labeled with `newsDate` (prior day): עיקר + סיפורים מרכזיים from the morning news window  
2. **היום** — labeled with `date` (selected / Knesset day): רענון סדר היום + הכנסת היום (plenary, committees, רקע חיצוני)
