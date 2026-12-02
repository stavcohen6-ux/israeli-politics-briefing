/** Near-duplicate / same-event clustering for news items and briefing stories. */

import { isTitleEcho, pickDistinctBlurb, stripOutletSuffix } from "./plain-language.mjs";

const STOP = new Set([
  "כי",
  "על",
  "עם",
  "את",
  "של",
  "זה",
  "זו",
  "הוא",
  "היא",
  "הם",
  "הן",
  "גם",
  "לא",
  "אין",
  "יש",
  "כל",
  "בין",
  "אחרי",
  "לפני",
  "כאן",
  "דרך",
  "עוד",
  "רק",
  "כבר",
  "יותר",
  "פחות",
  "אבל",
  "או",
  "אם",
  "מה",
  "מי",
  "איך",
  "מתי",
  "איפה",
  "למה",
  "בזמן",
  "שעות",
  "לראשונה",
  "הודיע",
  "אמר",
  "דיווח",
  "הארץ",
  "ynet",
  "walla",
  "מעריב",
  "jpost",
  "haaretz",
]);

/** High-signal political / diplomatic proper names (Hebrew + common spellings). */
const NAME_RE =
  /נתניהו|בנט|איזנקוט|אייזנקוט|גנץ|לפיד|סמוטריץ(?:׳|')?|בן[\s\-־]?גביר|טראמפ|ביידן|הרצוג|גולדקנופף|דרעי|חמאס|חיזבאללה|איראן|עזה|וושינגטון|בית[\s\-־]?הלבן/giu;

const CALL_RE = /שוחח|שיח[הת]|דנ[ויו]|מסרה?|טלפון|פגישה|שיחת/u;

function normalizeToken(raw) {
  let t = String(raw || "")
    .toLowerCase()
    .replace(/[״"']/g, "");
  // Strip common Hebrew proclitics (ו/ב/ל/מ/ה/כ/ש) when remainder is still a word.
  for (let i = 0; i < 2; i += 1) {
    if (t.length > 3 && /^[ובלמהכש]/u.test(t)) {
      const next = t.slice(1);
      if (next.length >= 3) t = next;
      else break;
    } else break;
  }
  // Normalize אייזנקוט → איזנקוט
  if (t === "אייזנקוט") t = "איזנקוט";
  return t;
}

export function tokensFromText(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/u)
    .map(normalizeToken)
    .filter((t) => t.length > 2 && !STOP.has(t));
}

export function extractNames(text) {
  const hay = String(text || "");
  const found = new Set();
  for (const m of hay.matchAll(NAME_RE)) {
    let n = m[0].toLowerCase().replace(/[״"']/g, "").replace(/[\s\-־]+/g, " ").trim();
    if (n === "אייזנקוט") n = "איזנקוט";
    if (n === "בן גביר" || n === "בן-גביר" || n === "בן־גביר") n = "בן גביר";
    if (n.includes("לבן")) n = "בית הלבן";
    found.add(n);
  }
  return found;
}

export function jaccard(a, b) {
  const A = new Set(a);
  const B = new Set(b);
  let inter = 0;
  for (const x of A) if (B.has(x)) inter += 1;
  const union = A.size + B.size - inter;
  return union ? inter / union : 0;
}

function sharedNames(a, b) {
  const out = [];
  for (const n of a) if (b.has(n)) out.push(n);
  return out;
}

/**
 * Same-event decision for two text blobs (title+body or RSS title+description).
 * Tuned so Eizenkot–Trump call variants merge, while Eizenkot–Bennett coordination does not.
 */
export function sameEvent(textA, textB) {
  const a = String(textA || "");
  const b = String(textB || "");
  const toksA = tokensFromText(a);
  const toksB = tokensFromText(b);
  const j = jaccard(toksA, toksB);
  const namesA = extractNames(a);
  const namesB = extractNames(b);
  const shared = sharedNames(namesA, namesB);
  const bothCall = CALL_RE.test(a) && CALL_RE.test(b);

  // Two+ shared named entities + overlapping substance → same event.
  if (shared.length >= 2 && (j >= 0.1 || bothCall)) return true;
  // One shared name + strong lexical overlap.
  if (shared.length >= 1 && j >= 0.22) return true;
  // Pure lexical near-duplicate headlines.
  if (j >= 0.28) return true;
  return false;
}

function itemText(item) {
  return `${item.title || ""} ${item.description || item.body || ""}`;
}

/**
 * Greedy cluster of RSS-like items into same-event groups.
 * Preserves first-seen order of cluster seeds; items append to best match.
 */
export function clusterSameEventItems(items, { maxClusters = 8 } = {}) {
  const clusters = [];
  for (const item of items || []) {
    const text = itemText(item);
    let best = null;
    let bestScore = -1;
    for (const c of clusters) {
      if (!sameEvent(c.seedText, text) && !sameEvent(c.reprText, text)) continue;
      const score = jaccard(tokensFromText(c.reprText), tokensFromText(text));
      const shared = sharedNames(extractNames(c.reprText), extractNames(text)).length;
      const combined = score + shared * 0.15;
      if (combined > bestScore) {
        bestScore = combined;
        best = c;
      }
    }
    if (best) {
      best.items.push(item);
      // Refresh representative with the newest / densest title briefly.
      best.reprText = `${best.reprText} ${item.title || ""}`.slice(0, 800);
    } else {
      clusters.push({
        seedText: text,
        reprText: text,
        items: [item],
      });
    }
  }
  clusters.sort(
    (a, b) =>
      b.items.length - a.items.length ||
      (b.items[0].publishedMs || 0) - (a.items[0].publishedMs || 0)
  );
  return clusters.slice(0, maxClusters);
}

function dedupeSources(sources) {
  const out = [];
  const seen = new Set();
  for (const s of sources || []) {
    if (!s?.url) continue;
    const key = String(s.url);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ label: s.label || "מקור", url: s.url });
    if (out.length >= 6) break;
  }
  return out;
}

/** Keep one short blurb — do not concatenate every outlet's copy; never a title echo. */
function mergeBodies(title, bodies) {
  return pickDistinctBlurb(title, bodies || [], 280);
}

/**
 * Merge near-duplicate briefing stories (JSON schema) into one item each,
 * keeping the first occurrence's place in the list and combining sources.
 */
export function mergeNearDuplicateStories(stories) {
  if (!Array.isArray(stories) || stories.length < 2) return stories || [];
  const used = new Set();
  const out = [];
  for (let i = 0; i < stories.length; i += 1) {
    if (used.has(i)) continue;
    const primary = stories[i];
    const group = [primary];
    used.add(i);
    const primaryText = `${primary.title || ""} ${primary.body || ""}`;
    for (let j = i + 1; j < stories.length; j += 1) {
      if (used.has(j)) continue;
      const other = stories[j];
      const otherText = `${other.title || ""} ${other.body || ""}`;
      if (sameEvent(primaryText, otherText)) {
        group.push(other);
        used.add(j);
      }
    }
    if (group.length === 1) {
      const title = stripOutletSuffix(primary.title).slice(0, 140) || primary.title;
      const body = pickDistinctBlurb(title, [primary.body, primary.title]);
      out.push({ ...primary, title, body });
      continue;
    }
    const title = stripOutletSuffix(primary.title).slice(0, 140);
    const body = mergeBodies(
      title,
      group.flatMap((s) => [s.body, s.title])
    );
    const sources = dedupeSources(group.flatMap((s) => s.sources || []));
    out.push({
      title: title || stripOutletSuffix(primary.title) || primary.title,
      body,
      sources,
    });
  }
  return out;
}

/** Ensure published stories never keep a title-echo body (client + patch path). */
export function ensureDistinctStoryBodies(stories) {
  return (stories || []).map((story) => {
    const title = stripOutletSuffix(story?.title).slice(0, 140) || story?.title || "";
    let body = pickDistinctBlurb(title, [story?.body, story?.title]);
    if (isTitleEcho(title, body)) body = "";
    const out = { ...story, title, body };
    return out;
  });
}
