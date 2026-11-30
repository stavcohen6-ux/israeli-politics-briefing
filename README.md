# תדריך — Israeli politics briefing (web)

Mobile-first Hebrew daily politics briefing. Bright static site with a 7-day date picker (today + 6 days back, Asia/Jerusalem).

## Public phone URL (no Grok / Cursor login)

Open on any phone browser:

**https://cdn.jsdelivr.net/gh/stavcohen6-ux/israeli-politics-briefing@main/index.html**

### Optional: GitHub Pages (cleaner URL)

This agent can’t flip the Pages toggle (API scope). Once, in GitHub:

1. Repo **Settings → Pages**
2. **Build and deployment → Source:** GitHub Actions

Then the site will be at:

**https://stavcohen6-ux.github.io/israeli-politics-briefing/**

(A `Deploy GitHub Pages` workflow is already in `.github/workflows/pages.yml`.)

## Preview locally

```bash
python3 -m http.server 8000 --bind 127.0.0.1
# open http://127.0.0.1:8000
```

## Content

Briefings live under `data/YYYY-MM-DD.json`. Missing dates show "אין תדריך לתאריך זה עדיין."
