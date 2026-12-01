/** Deterministic Hebrew briefing composer → site JSON schema. */

import { weekdayHeFromYmd, previousJerusalemYmd } from "./jerusalem.mjs";
import { summarizeSnippets } from "./pdf-extract.mjs";
import { mergeCommitteeText } from "./agenda-subject.mjs";
import { clusterSameEventItems, mergeNearDuplicateStories } from "./story-merge.mjs";
import { attachExternalNotes } from "./external-note.mjs";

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

function storyFromCluster(cluster) {
  const items = [...cluster.items].sort((a, b) => (b.publishedMs || 0) - (a.publishedMs || 0));
  const primary = items[0];
  const title = primary.title.replace(/\s*-\s*(ynet|וואלה|מעריב|JPost|Haaretz).*$/i, "").trim();
  // One short blurb from the lead item — sources carry the other outlets.
  const body = String(primary.description || primary.title || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 280);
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
    };
  });
  // Soft path: optional רקע חיצוני from already-fetched allowlisted news (reveal via UI button).
  return attachExternalNotes(base, newsItems);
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
    `- Phone UI is two parts: אתמול (news: עיקר + סיפורים מרכזיים) and היום (Knesset: רענון / הכנסת היום / רקע חיצוני).`,
    `- date = Knesset/"today" Asia/Jerusalem civil day; newsDate = prior civil day (news window label). Keep both.`,
    `- Hebrew facts-first; cluster/rank last-24h political news (~5–8 stories) into changed[] + stories[] only — no בכנסת status lines in עיקר.`,
    `- Merge near-duplicate same-event stories into one item with combined source links (e.g. multiple outlets on the same Eizenkot–Trump call). Do not invent new events.`,
    `- Keep Knesset plenary (~8–12 priority bills with one-line gists; rest in otherBills) and public committees.`,
    `- Committees with uploads: 2–3 Hebrew sentences from allowlisted PDF text. If there is no usable upload, summarize the official agenda item (keep "ביטול החוק" when that is the bill). Use "אין חומרי רקע" only when neither exists.`,
    `- Keep optional committees[].externalNote { text, sources[] } when present (allowlisted non-Knesset blurb for the UI button). Notes must explain the discussion topic/bill background, not narrate a sitting that already started. Do not invent notes; preserve לא מכנסת labeling in the client.`,
    `- Name glosses for non-famous figures; no open-questions / source-limitations sections.`,
    `- Preserve JSON schema used by app.js (date, newsDate, weekdayHe, changed, stories[], plenary, committees[], optional externalNote).`,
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
  const stories = mergeNearDuplicateStories(clusters.map(storyFromCluster));
  const changed = buildChanged({ stories, previous: previousBriefing });
  const committees = buildCommittees(knesset, extracts, news.items || []);
  const newsDate = previousJerusalemYmd(ymd);
  return {
    date: ymd,
    newsDate,
    weekdayHe: weekdayHeFromYmd(ymd),
    newsWeekdayHe: weekdayHeFromYmd(newsDate),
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
      parts: { news: "אתמול", knesset: "היום" },
    },
  };
}
