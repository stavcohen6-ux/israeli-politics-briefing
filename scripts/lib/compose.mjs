/** Deterministic Hebrew briefing composer → site JSON schema. */

import { weekdayHeFromYmd } from "./jerusalem.mjs";
import { summarizeSnippets } from "./pdf-extract.mjs";

const POLITICAL_RE =
  /כנסת|ממשל|קואליצ|אופוזיצ|נתניהו|בנט|איזנקוט|גנץ|לפיד|סמוטריץ|בן גביר|חוק[־\- ]?יסוד|בג["״]ץ|יועמ|פרקליט|תקציב|ועד[הת]|מליאה|גיוס|חרד|התנחל|עזה|חמאס|איראן|ביטחון|משטרה|בחירות|מפלג|שר |שרה |ראש הממשלה|ליכוד|יש עתיד|ש״ס|ש"ס|יהדות התורה|הציונות הדתית/iu;

function tokens(title) {
  return String(title || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/u)
    .filter((t) => t.length > 2);
}

function jaccard(a, b) {
  const A = new Set(a);
  const B = new Set(b);
  let inter = 0;
  for (const x of A) if (B.has(x)) inter += 1;
  const union = A.size + B.size - inter;
  return union ? inter / union : 0;
}

function isPolitical(item) {
  const hay = `${item.title} ${item.description || ""}`;
  return POLITICAL_RE.test(hay);
}

function clusterItems(items) {
  const political = items.filter(isPolitical);
  const pool = political.length >= 8 ? political : items;
  const clusters = [];
  for (const item of pool) {
    const toks = tokens(item.title);
    let best = null;
    let bestScore = 0;
    for (const c of clusters) {
      const score = jaccard(toks, c.tokens);
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    if (best && bestScore >= 0.28) {
      best.items.push(item);
      // merge tokens lightly
      for (const t of toks) best.tokens.push(t);
    } else {
      clusters.push({ tokens: [...toks], items: [item] });
    }
  }
  clusters.sort((a, b) => b.items.length - a.items.length || (b.items[0].publishedMs || 0) - (a.items[0].publishedMs || 0));
  return clusters.slice(0, 8);
}

function storyFromCluster(cluster) {
  const items = [...cluster.items].sort((a, b) => (b.publishedMs || 0) - (a.publishedMs || 0));
  const primary = items[0];
  const title = primary.title.replace(/\s*-\s*(ynet|וואלה|מעריב|JPost|Haaretz).*$/i, "").trim();
  const bodies = [];
  for (const it of items.slice(0, 4)) {
    const bit = (it.description || it.title).trim();
    if (bit && !bodies.includes(bit)) bodies.push(bit);
  }
  const body = bodies.join(" ").replace(/\s+/g, " ").trim().slice(0, 520);
  const sources = [];
  const seen = new Set();
  for (const it of items) {
    const key = it.url;
    if (seen.has(key)) continue;
    seen.add(key);
    sources.push({ label: it.sourceLabel, url: it.url });
    if (sources.length >= 4) break;
  }
  return { title: title.slice(0, 140), body: body || title, sources };
}

function buildChanged({ stories, knesset, previous }) {
  const lines = [];
  if (!previous) {
    lines.push("אין digest קודם להשוואה — תדריך לפי 24 השעות האחרונות.");
  }
  if (stories[0]) lines.push(`במרכז: ${stories[0].title}`);
  if (stories[1]) lines.push(`גם: ${stories[1].title}`);
  if (knesset.plenary) {
    lines.push(
      `בכנסת: מליאה מ־${knesset.plenary.time || "—"} (${knesset.plenary.billCount || knesset.plenary.priorityBills?.length || 0} הצעות); ${knesset.committees.length} ועדות פתוחות.`
    );
  } else if (knesset.committees?.length) {
    lines.push(`בכנסת: ${knesset.committees.length} ועדות פתוחות; אין מליאה מתוזמנת במאגר להיום.`);
  } else {
    lines.push("בכנסת: לא נמצאו ישיבות פתוחות במאגר להיום.");
  }
  return lines.slice(0, 4);
}

function buildCommittees(knesset, extracts) {
  const byId = new Map((extracts || []).map((e) => [e.committeeSessionId, e]));
  return (knesset.committees || []).map((c) => {
    const extract = byId.get(c.committeeSessionId);
    const summaryFromPdf = extract ? summarizeSnippets(extract.snippets) : null;
    const hasUploads = (c.background || []).length > 0;
    let summary =
      summaryFromPdf ||
      (hasUploads ? "חומרי רקע מצורפים (ללא תקציר אוטומטי)" : "אין חומרי רקע");
    if (!summaryFromPdf && c.note && /הצבע/u.test(c.note)) {
      summary = `${summary} · ייתכנו הצבעות`;
    } else if (!summaryFromPdf && c.note) {
      const note = c.note.replace(/\s+/g, " ").trim().slice(0, 80);
      if (note && !hasUploads) summary = `${summary} · ${note}`;
    }
    const agendaNote = /עד שעה|תימשך|תמשך/u.test(c.note || "")
      ? c.note.replace(/\s+/g, " ").trim().slice(0, 60)
      : undefined;
    return {
      time: c.time,
      title: c.title,
      summary,
      agendaUrl: c.agendaUrl,
      ...(agendaNote ? { agendaNote } : {}),
      background: (c.background || []).slice(0, 3).map((b) => ({ label: b.label, url: b.url })),
    };
  });
}

function stripInternal(plenary) {
  if (!plenary) return null;
  return {
    time: plenary.time,
    title: plenary.title,
    priorityBills: (plenary.priorityBills || []).map((b) => ({ name: b.name, gist: b.gist })),
    otherBills: plenary.otherBills || [],
    torNote: plenary.torNote,
    torUrl: plenary.torUrl,
  };
}

/**
 * Optional Cursor Cloud Agent polish when CURSOR_API_KEY is set.
 * Launches a short agent to rewrite data/YYYY-MM-DD.json on main.
 * Returns { launched, agentId?, url?, error? }.
 */
export async function maybeLaunchCursorPolish({ ymd, repoUrl = "https://github.com/stavcohen6-ux/israeli-politics-briefing" }) {
  const key = process.env.CURSOR_API_KEY;
  if (!key || process.env.SKIP_CURSOR_POLISH === "1") {
    return { launched: false, reason: "no_CURSOR_API_KEY_or_skipped" };
  }
  const prompt = [
    `Daily Israeli politics briefing polish for ${ymd} (Asia/Jerusalem).`,
    `Repo already has data/${ymd}.json from the deterministic GitHub Actions ingest.`,
    `Improve that file in place on branch main (workOnCurrentBranch):`,
    `- Hebrew facts-first; cluster/rank last-24h political news (~5–8 stories).`,
    `- Keep Knesset plenary (~8–12 priority bills with one-line gists; rest in otherBills) and public committees.`,
    `- Committees with uploads: 2–3 Hebrew sentences from allowlisted PDF text; else only "אין חומרי רקע".`,
    `- Name glosses for non-famous figures; no open-questions / source-limitations sections.`,
    `- Preserve JSON schema used by app.js (date, weekdayHe, changed, stories[], plenary, committees[]).`,
    `Commit and push to main so GitHub Pages redeploys. Do not open a PR.`,
  ].join("\n");

  try {
    const res = await fetch("https://api.cursor.com/v1/agents", {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${key}:`).toString("base64")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: `Daily briefing ${ymd}`,
        prompt: { text: prompt },
        repos: [{ url: repoUrl, startingRef: "main" }],
        workOnCurrentBranch: true,
        autoCreatePR: false,
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { launched: false, error: `HTTP ${res.status}`, body };
    }
    return {
      launched: true,
      agentId: body.agent?.id,
      url: body.agent?.url,
      runId: body.run?.id,
    };
  } catch (err) {
    return { launched: false, error: String(err?.message || err) };
  }
}

export function composeBriefing({ ymd, news, knesset, extracts, previousBriefing }) {
  const clusters = clusterItems(news.items || []);
  const stories = clusters.map(storyFromCluster);
  const changed = buildChanged({ stories, knesset, previous: previousBriefing });
  const committees = buildCommittees(knesset, extracts);
  return {
    date: ymd,
    weekdayHe: weekdayHeFromYmd(ymd),
    changed,
    stories,
    plenary: stripInternal(knesset.plenary),
    committees,
    meta: {
      generatedAt: new Date().toISOString(),
      generator: "scripts/run-daily.mjs",
      newsItemCount: news.items?.length || 0,
      newsErrors: news.errors || [],
      mode: "deterministic",
    },
  };
}
