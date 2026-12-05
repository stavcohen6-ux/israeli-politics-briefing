/** Deterministic Hebrew briefing composer → site JSON schema. */

import { weekdayHeFromYmd, previousJerusalemYmd } from "./jerusalem.mjs";
import { summarizeSnippets } from "./pdf-extract.mjs";
import { mergeCommitteeText } from "./agenda-subject.mjs";
import {
  clusterSameEventItems,
  collapseTakeaways,
  ensureDistinctStoryBodies,
  mergeNearDuplicateStories,
} from "./story-merge.mjs";
import { attachExternalNotes } from "./external-note.mjs";
import { normalizeSource } from "./sources.mjs";
import {
  buildDayMap,
  buildTakeaways,
  enrichBills,
  enrichCommittee,
  enrichStoryWho,
  looksLikeOutcomeText,
  plainHeFromBill,
  pickDistinctBlurb,
  stripOutletSuffix,
} from "./plain-language.mjs";

const POLITICAL_RE =
  /כנסת|ממשל|קואליצ|אופוזיצ|נתניהו|בנט|איזנקוט|גנץ|לפיד|סמוטריץ|בן גביר|חוק[־\- ]?יסוד|בג["״]ץ|יועמ|פרקליט|תקציב|ועד[הת]|מליאה|גיוס|חרד|התנחל|עזה|חמאס|איראן|ביטחון|משטרה|בחירות|מפלג|שר |שרה |ראש הממשלה|ליכוד|יש עתיד|ש״ס|ש"ס|יהדות התורה|הציונות הדתית|טראמפ/iu;

function isPolitical(item) {
  const hay = `${item.title} ${item.description || ""}`;
  return POLITICAL_RE.test(hay);
}

function clusterItems(items) {
  const political = (items || []).filter(isPolitical);
  const pool = political.length >= 8 ? political : items || [];
  return clusterSameEventItems(pool, { maxClusters: 8 });
}

function isDirectOutletUrl(url) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host && !host.includes("news.google.com");
  } catch {
    return false;
  }
}

function storyFromCluster(cluster) {
  const items = [...cluster.items].sort((a, b) => (b.publishedMs || 0) - (a.publishedMs || 0));
  // Prefer a direct publisher over Google News so titles/attribution aren't all "כאן 11".
  const primary = items.find((it) => isDirectOutletUrl(it.url)) || items[0];
  const title = stripOutletSuffix(primary.title).slice(0, 140);
  // Blurb: best distinct description across the cluster (never title-echo / never body===title).
  const body = pickDistinctBlurb(
    title,
    items.flatMap((it) => [it.description, it.title])
  );
  const sources = [];
  const seen = new Set();
  // Direct outlets first in the source list.
  const ordered = [
    ...items.filter((it) => isDirectOutletUrl(it.url)),
    ...items.filter((it) => !isDirectOutletUrl(it.url)),
  ];
  for (const it of ordered) {
    const normalized = normalizeSource({
      label: it.sourceLabel,
      url: it.url,
      originalUrl: it.originalUrl,
    });
    if (!normalized) continue;
    const key = normalized.url;
    if (seen.has(key)) continue;
    seen.add(key);
    sources.push(normalized);
    if (sources.length >= 4) break;
  }
  return { title: title || String(primary.title || "").slice(0, 140), body, sources };
}

function buildChanged({ stories, previous }) {
  // News-only bullets for the "אתמול" part — Knesset status lives under "היום".
  const lines = [];
  if (!previous) {
    lines.push("אין digest קודם להשוואה — תדריך לפי 24 השעות האחרונות.");
  }
  for (const story of stories || []) {
    if (!story?.title) continue;
    if (lines.includes(story.title)) continue;
    lines.push(story.title);
    if (lines.length >= 4) break;
  }
  return lines.slice(0, 4);
}

function buildCommittees(knesset, extracts, newsItems) {
  const byId = new Map((extracts || []).map((e) => [e.committeeSessionId, e]));
  const base = (knesset.committees || []).map((c) => {
    const extract = byId.get(c.committeeSessionId);
    const summaryFromPdf = extract ? summarizeSnippets(extract.snippets) : null;
    const outcomeFromDocs = extract
      ? summarizeSnippets(extract.outcomeSnippets || extract.snippets?.filter((s) => s.kind === "outcome") || [])
      : null;
    const outcomeSummary =
      outcomeFromDocs && looksLikeOutcomeText(outcomeFromDocs) ? outcomeFromDocs : undefined;
    const { summary, agendaNote } = mergeCommitteeText({
      title: c.title,
      items: c.items,
      note: c.note,
      pdfSummary: summaryFromPdf,
    });
    return {
      time: c.time,
      title: c.title,
      summary,
      agendaUrl: c.agendaUrl,
      ...(agendaNote ? { agendaNote } : {}),
      background: (c.background || []).slice(0, 3).map((b) => ({ label: b.label, url: b.url })),
      ...(c.sessionEnded ? { sessionEnded: true } : {}),
      ...(c.cancelled ? { cancelled: true } : {}),
      ...(c.statusDesc ? { statusDesc: c.statusDesc } : {}),
      ...(c.finishDate ? { finishDate: c.finishDate } : {}),
      ...(outcomeSummary ? { outcomeSummary } : {}),
    };
  });
  // Soft path: optional רקע חיצוני from already-fetched allowlisted news (reveal via UI button).
  return attachExternalNotes(base, newsItems).map(enrichCommittee);
}

function stripInternal(plenary) {
  if (!plenary) return null;
  const priorityBills = enrichBills(
    (plenary.priorityBills || []).map((b) => ({
      name: b.name,
      gist: b.gist,
      plainHe: b.plainHe || plainHeFromBill(b),
    }))
  );
  const otherBills = (plenary.otherBills || []).map((line) => {
    if (typeof line === "string") {
      const split = line.split(/\s+[—–-]\s+/u);
      const name = split[0] || line;
      const gist = split.slice(1).join(" — ") || line;
      const plainHe = plainHeFromBill({ name, gist });
      return plainHe ? `${name} — ${gist} · ${plainHe}` : line;
    }
    const plainHe = line.plainHe || plainHeFromBill(line);
    return plainHe ? { ...line, plainHe } : line;
  });
  return {
    time: plenary.time,
    title: plenary.title,
    priorityBills,
    otherBills,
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
    `- Phone UI is two parts: אתמול (news: סיפורים מרכזיים; no עיקר section) and היום (Knesset: רענון / הכנסת היום / רקע חיצוני).`,
    `- date = Knesset/"today" Asia/Jerusalem civil day; newsDate = prior civil day (news window label). Keep both.`,
    `- Hebrew facts-first; cluster/rank last-24h political news (~5–8 stories) into changed[] + stories[] only — no בכנסת status lines in changed[].`,
    `- Merge near-duplicate same-event stories into one item with combined source links (e.g. multiple outlets on the same Eizenkot–Trump call). Do not invent new events.`,
    `- Keep Knesset plenary (~8–12 priority bills with one-line gists; rest in otherBills) and public committees.`,
    `- Committees with uploads: 2–3 Hebrew sentences from allowlisted PDF text. If there is no usable upload, summarize the official agenda item (keep "ביטול החוק" when that is the bill). Use "אין חומרי רקע" only when neither exists.`,
    `- Keep optional committees[].externalNote { text, sources[] } when present (allowlisted non-Knesset blurb for the UI button). Notes must explain the discussion topic/bill background, not narrate a sitting that already started. Do not invent notes; client shows body + sources only (no «לא מכנסת» inner label).`,
    `- Name glosses for non-famous figures as figures[{name,role}] only — do not emit whyToday / «למה זה חשוב היום»; no open-questions / source-limitations sections.`,
    `- Ordinary-reader fields: takeaways[] (≤3 plain Hebrew from news/changed/stories), optional dayMap (not shown in phone UI), bills/committees plainHe for composer; phone UI shows one coherent committee summary (no במילים פשוטות/פרטים split). Strip outlet names from story titles.`,
    `- Preserve JSON schema used by app.js (date, newsDate, weekdayHe, changed, stories[], takeaways, plenary, committees[], optional externalNote / plainHe / figures).`,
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
  const stories = ensureDistinctStoryBodies(
    mergeNearDuplicateStories(clusters.map(storyFromCluster)).map(enrichStoryWho)
  );
  const changed = buildChanged({ stories, previous: previousBriefing });
  const committees = buildCommittees(knesset, extracts, news.items || []);
  const plenary = stripInternal(knesset.plenary);
  // At most one takeaway per developing arc (don't emit 3 מו"מ variants).
  const takeaways = collapseTakeaways(buildTakeaways({ changed, stories }), { max: 3 });
  const dayMap = buildDayMap({ stories, changed, plenary, committees });
  const newsDate = previousJerusalemYmd(ymd);
  return {
    date: ymd,
    newsDate,
    weekdayHe: weekdayHeFromYmd(ymd),
    newsWeekdayHe: weekdayHeFromYmd(newsDate),
    takeaways,
    dayMap,
    changed,
    stories,
    plenary,
    committees,
    meta: {
      generatedAt: new Date().toISOString(),
      generator: "scripts/run-daily.mjs",
      newsItemCount: news.items?.length || 0,
      newsErrors: news.errors || [],
      mode: "deterministic",
      parts: { news: "אתמול", knesset: "היום" },
      plainLanguage: true,
    },
  };
}
