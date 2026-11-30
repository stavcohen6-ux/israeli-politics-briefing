#!/usr/bin/env node
/**
 * Daily briefing refresh for GitHub Pages.
 * Ingest last ~24h news + Knesset day → data/YYYY-MM-DD.json
 *
 * Usage:
 *   node scripts/run-daily.mjs
 *   node scripts/run-daily.mjs --date=2026-12-01
 *   node scripts/run-daily.mjs --dry-run
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { jerusalemYmd } from "./lib/jerusalem.mjs";
import { fetchNewsWindow } from "./lib/rss.mjs";
import { fetchKnessetDay } from "./lib/knesset.mjs";
import { extractCommitteeSnippets } from "./lib/pdf-extract.mjs";
import { composeBriefing, maybeLaunchCursorPolish } from "./lib/compose.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");

function parseArgs(argv) {
  const out = { date: null, dryRun: false, skipPdf: false, skipPolish: false };
  for (const a of argv) {
    if (a === "--dry-run") out.dryRun = true;
    else if (a === "--skip-pdf") out.skipPdf = true;
    else if (a === "--skip-polish") out.skipPolish = true;
    else if (a.startsWith("--date=")) out.date = a.slice("--date=".length);
  }
  return out;
}

function loadPrevious(ymd) {
  // Prefer yesterday file if present
  const [y, m, d] = ymd.split("-").map(Number);
  const prev = new Date(Date.UTC(y, m - 1, d));
  prev.setUTCDate(prev.getUTCDate() - 1);
  const py = prev.getUTCFullYear();
  const pm = String(prev.getUTCMonth() + 1).padStart(2, "0");
  const pd = String(prev.getUTCDate()).padStart(2, "0");
  const path = join(ROOT, "data", `${py}-${pm}-${pd}.json`);
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const ymd = args.date || jerusalemYmd();
  console.log(`Daily briefing for ${ymd} (Asia/Jerusalem)`);

  console.log("Fetching news…");
  const news = await fetchNewsWindow({ hours: 24 });
  console.log(`  items=${news.items.length} errors=${news.errors.length}`);
  for (const e of news.errors) console.warn(`  feed error ${e.feed}: ${e.error}`);

  console.log("Fetching Knesset…");
  const knesset = await fetchKnessetDay({ ymd });
  console.log(
    `  plenary=${knesset.plenary ? knesset.plenary.time : "none"} committees=${knesset.committees.length}`
  );

  let extracts = [];
  if (!args.skipPdf) {
    console.log("Extracting committee background PDFs…");
    extracts = await extractCommitteeSnippets(knesset.committees);
    const ok = extracts.reduce((n, e) => n + e.snippets.filter((s) => s.ok).length, 0);
    console.log(`  pdf snippets ok=${ok}`);
  }

  const previous = loadPrevious(ymd);
  const briefing = composeBriefing({ ymd, news, knesset, extracts, previousBriefing: previous });
  // Strip meta from public site file (keep schema clean for app.js)
  const { meta, ...publicJson } = briefing;

  const outPath = join(ROOT, "data", `${ymd}.json`);
  const rawPath = join(ROOT, "data", "_raw", `${ymd}.json`);
  if (!args.dryRun) {
    mkdirSync(dirname(outPath), { recursive: true });
    mkdirSync(dirname(rawPath), { recursive: true });
    writeFileSync(outPath, `${JSON.stringify(publicJson, null, 2)}\n`, "utf8");
    writeFileSync(
      rawPath,
      `${JSON.stringify({ meta, news, knesset, extracts }, null, 2)}\n`,
      "utf8"
    );
    console.log(`Wrote ${outPath}`);
  } else {
    console.log(JSON.stringify(publicJson, null, 2));
  }

  if (!args.skipPolish && !args.dryRun) {
    console.log("Optional Cursor polish…");
    const polish = await maybeLaunchCursorPolish({ ymd });
    console.log(JSON.stringify(polish));
  }

  console.log(
    JSON.stringify({
      ok: true,
      date: ymd,
      stories: publicJson.stories.length,
      committees: publicJson.committees.length,
      plenary: !!publicJson.plenary,
      meta,
    })
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
