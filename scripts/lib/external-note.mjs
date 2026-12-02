/**
 * Soft external background notes for thin committees.
 * Uses only already-fetched allowlisted news (no new host crawls).
 * Prefer topic/bill background — not blow-by-blow of a sitting already underway.
 * Shown in the UI only after the user taps "רקע חיצוני".
 */

import { normalizeSource } from "./sources.mjs";

const STOP = new Set([
  "ועדה",
  "וועדה",
  "מיוחדת",
  "זמנית",
  "דיון",
  "הצעת",
  "הצעה",
  "חוק",
  "תיקון",
  "ביטול",
  "ענייני",
  "פיקוח",
  "ישיבה",
  "הכנה",
  "קריאה",
  "ראשונה",
  "שנייה",
  "שלישית",
  "תשפז",
  "תשפ",
  "ממשלה",
  "כנסת",
  "אישרה",
  "אושרה",
  "תומכים",
  "מתנגדים",
  "שינויים",
  "הסדר",
  "נוסח",
]);

/** Light Hebrew synonym bridges for common bill topics. */
const SYNONYMS = [
  ["יועץ", "משפטי", "יועמש"],
  ["שפיטה", "שופטים"],
  ["תקשורת", "שידורים"],
  ["פשיעה", "אלימות", "ערבית"],
  ["נגב", "גליל", "תקומה"],
  ["שוויון", "חברתי", "כלכלי"],
];

const ALLOWED_HOST_SUFFIXES = [
  "ynet.co.il",
  "walla.co.il",
  "maariv.co.il",
  "jpost.com",
  "haaretz.co.il",
  "haaretz.com",
  "timesofisrael.com",
  "globes.co.il",
  "kan.org.il",
  "news.google.com",
];

const BLOCKED_HOST_RE =
  /(?:^|\.)(?:i24news\.tv|i24news\.com|mako\.co\.il|n12\.co\.il|13tv\.co\.il|reshet\.tv|channel13\.co\.il)$/i;

function normalizeToken(raw) {
  let t = String(raw || "")
    .toLowerCase()
    .replace(/[״"']/g, "");
  // Strip only definite ה / conjunctive ו — avoid ב/ל/מ/ש which mangle roots.
  if (t.length > 4 && /^[הו]/u.test(t)) t = t.slice(1);
  return t;
}

function contentTokens(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/יועמ["״']?ש/gu, "יועמש")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/u)
    .map(normalizeToken)
    .filter((t) => t.length >= 4 && !STOP.has(t) && !/^\d+$/.test(t));
}

function hostOk(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    const host = u.hostname.toLowerCase();
    if (BLOCKED_HOST_RE.test(host)) return false;
    return ALLOWED_HOST_SUFFIXES.some((s) => host === s || host.endsWith(`.${s}`));
  } catch {
    return false;
  }
}

export function needsExternalNote(committee) {
  const summary = String(committee?.summary || "").trim();
  const bg = committee?.background?.length || 0;
  if (!summary || summary.startsWith("אין חומרי רקע")) return true;
  if (bg === 0 && summary.length < 160) return true;
  return false;
}

/** Coverage of the sitting itself — demote; we want topic background instead. */
const MEETING_REPORT_RE =
  /עימות\s+חריף\s+בוועד|הוצא(?:ה)?\s+מהדיון|במהלך\s+הישיבה|בישיבת\s+הוועד|דיון\s+סוער\s+בוועד|חברי\s+הכנסת\s+התעמתו|הישיבה\s+התפרצה/u;

const TOPIC_BACKGROUND_RE =
  /מה\s+השינוי|למה\s+חשוב|רקע|הסבר|מהות|ההצעה\s+קובעת|נועד(?:ה)?\s+ל|פיצול\s+תפקיד|ביטול\s+החוק|קריאה\s+ראשונה|השפיטה|יועמ["״']?ש|תקציב|תוכנית/u;

function synonymBoost(committeeKeys, hay) {
  let boost = 0;
  for (const group of SYNONYMS) {
    const inCommittee = group.some((g) => committeeKeys.includes(g));
    const inNews = group.some((g) => hay.has(g));
    // A topic-bridge hit is strong enough to count as two overlaps.
    if (inCommittee && inNews) boost += 2;
  }
  return boost;
}

function scoreMatch(committeeKeys, item) {
  const blob = `${item.title || ""} ${item.description || item.body || ""}`;
  const hay = new Set(contentTokens(blob));
  if (!committeeKeys.length || !hay.size) return 0;
  let hits = 0;
  for (const t of committeeKeys) if (hay.has(t)) hits += 1;
  const syn = synonymBoost(committeeKeys, hay);
  const total = hits + syn;
  // Prefer precision: need 2+ subject overlaps (direct and/or synonym group).
  if (total < 2) return 0;
  let score = total / Math.max(committeeKeys.length, 2) + total * 0.05;
  if (TOPIC_BACKGROUND_RE.test(blob)) score += 0.15;
  if (MEETING_REPORT_RE.test(blob)) score -= 0.35;
  return score;
}

function topicKeys(committee) {
  // Discussion topic = title + agenda/summary substance (not meeting logistics).
  const agenda = String(committee.summary || "")
    .replace(/^אין חומרי רקע.*$/u, "")
    .trim();
  return [...new Set(contentTokens(`${committee.title || ""} ${agenda}`))];
}

/**
 * @returns {{ text: string, sources: {label:string,url:string}[] } | null}
 */
export function buildExternalNote(committee, newsItems) {
  if (!needsExternalNote(committee)) return null;
  const keys = topicKeys(committee);
  if (keys.length < 2) return null;

  let best = null;
  let bestScore = 0;
  for (const item of newsItems || []) {
    const url = item.url || item.sources?.[0]?.url;
    if (!url || !hostOk(url)) continue;
    const score = scoreMatch(keys, item);
    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }
  if (!best || bestScore < 0.2) return null;

  const text = String(best.description || best.body || best.title || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 220);
  if (!text) return null;

  const sources = [];
  if (best.url && hostOk(best.url)) {
    const normalized = normalizeSource({
      label: best.sourceLabel || best.sources?.[0]?.label || "מקור",
      url: best.url,
      originalUrl: best.originalUrl,
    });
    if (normalized) sources.push(normalized);
  } else if (Array.isArray(best.sources)) {
    for (const s of best.sources) {
      const normalized = normalizeSource(s);
      if (normalized && hostOk(normalized.url)) {
        sources.push(normalized);
        break;
      }
    }
  }
  if (!sources.length) return null;

  return { text, sources };
}

export function attachExternalNotes(committees, newsItems) {
  return (committees || []).map((c) => {
    const note = buildExternalNote(c, newsItems);
    if (!note) {
      const { externalNote, ...rest } = c;
      return rest;
    }
    return { ...c, externalNote: note };
  });
}
