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

/** Markets / analysis sidebars — not the political negotiation arc. */
const SIDEBAR_RE = /בורסה|מניות|שוק\s+ההון/u;
/** Threat / crime headlines — keep out of coalition-formation collapse. */
const THREAT_HEAD_RE = /איומ|רדיפה\s+מחפירה|רצח|הצתת/u;
/** Foreign/diplomatic lead — do not fold into domestic מו"מ. */
const DIPLO_HEAD_RE = /טראמפ|וושינגטון|בית[\s\-־]?הלבן|F-?35|שגריר\s+ארה/u;
/** Change-bloc / Bennett–Eizenkot track markers. */
const CHANGE_BLOC_RE =
  /בנט|גוש\s+(?:השינוי|איזנקוט)|ממשלת\s+שינוי|סיעת\s+ביחד|מפלגת\s+ביחד|ישר[\s\-־]יחד|ראשי\s+(?:ה)?גוש|המשותפת|פוטש|מרד(?:ו|ים)?/u;
/** Negotiation / government-formation substance. */
const FORMATION_RE =
  /מו["״]?מ|משא\s*ו\s*מתן|הקמת\s+ממשל|הרכבת\s+ממשל|ממשלת\s+שינוי|קואליצ|ראשי\s+(?:ה)?גוש|פגיש(?:ת|ה)\s+ראשי|תיק(?:ים)?|מנדט|המשותפת|פוטש|מרד|ממשלה\s+ש(?:תישען|נשענת)|להקים\s+ממשל/u;
const DOMESTIC_OVERRIDE_RE =
  /גוש\s+(?:השינוי|איזנקוט)|ראשי\s+(?:ה)?גוש|סיעת\s+ביחד|מרדו|פוטש|בנט/u;

/**
 * Stable id for a developing domestic coalition / change-bloc arc, or null.
 * Collapses Eizenkot–Bennett rounds without swallowing Trump diplomacy or Netanyahu-only unity beats.
 */
export function formationArcId(text) {
  const t = String(text || "");
  if (!t.trim()) return null;
  if (SIDEBAR_RE.test(t)) return null;
  const head = t.slice(0, 180);
  if (THREAT_HEAD_RE.test(head)) return null;
  if (DIPLO_HEAD_RE.test(head) && !DOMESTIC_OVERRIDE_RE.test(head)) return null;
  if (!CHANGE_BLOC_RE.test(t)) return null;
  if (!FORMATION_RE.test(t)) return null;
  return "domestic-coalition-formation";
}

/** True when both texts are beats of the same developing arc (not merely near-duplicate headlines). */
export function sameArc(textA, textB) {
  const ta = String(textA || "");
  const tb = String(textB || "");
  const a = formationArcId(ta);
  const b = formationArcId(tb);
  if (a && b && a === b) return true;
  // Takeaway-length lines often omit formation verbs. Do not use this relaxation
  // on full story bodies (avoids swallowing unrelated בנט mentions into the arc).
  const shortA = ta.length <= 140;
  const shortB = tb.length <= 140;
  if (!shortA || !shortB) return false;
  if (SIDEBAR_RE.test(ta) || SIDEBAR_RE.test(tb)) return false;
  if (!CHANGE_BLOC_RE.test(ta) || !CHANGE_BLOC_RE.test(tb)) return false;
  const namesA = extractNames(ta);
  const namesB = extractNames(tb);
  const shareKey = ["איזנקוט", "בנט"].some((k) => namesA.has(k) && namesB.has(k));
  if (!shareKey) return false;
  return Boolean(a || b || FORMATION_RE.test(ta) || FORMATION_RE.test(tb));
}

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
 * Near-duplicate / same discrete event (e.g. one Eizenkot–Trump call across outlets).
 * Developing multi-beat arcs (coalition rounds) use sameArc / sameStoryGroup.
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

/** Near-duplicate event OR progressing same-arc beat. */
export function sameStoryGroup(textA, textB) {
  return sameEvent(textA, textB) || sameArc(textA, textB);
}

/** Prefer newest / most progressed substance for merged title+body. */
function substanceScore(story) {
  const title = String(story?.title || "");
  const body = String(story?.body || "");
  const hay = `${title} ${body}`;
  let score = body.length;
  if (story?.publishedMs) score += 200 + Math.min(100, Number(story.publishedMs) / 1e12);
  if (/נמשך|התבהר|כעת|עודכן|אחרי\s+ש/u.test(hay)) score += 80;
  if (/^החל[הת]|^החלה\s/u.test(title)) score -= 50;
  return score;
}

function pickLeadStory(group) {
  const list = group || [];
  if (!list.length) return null;
  const withMs = list.filter((s) => s?.publishedMs);
  if (withMs.length) {
    return [...withMs].sort((a, b) => (b.publishedMs || 0) - (a.publishedMs || 0))[0];
  }
  // No timestamps (published JSON): keep first-seen title slot; body picker still
  // prefers denser/progressed copy via candidate order below.
  const progressed = [...list].sort((a, b) => substanceScore(b) - substanceScore(a))[0];
  const first = list[0];
  if ((first?.body || "").length >= 48) return first;
  return progressed || first;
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
      const seedMatch = sameStoryGroup(c.seedText, text);
      const reprMatch = sameStoryGroup(c.reprText, text);
      if (!seedMatch && !reprMatch) continue;
      const score = jaccard(tokensFromText(c.reprText), tokensFromText(text));
      const shared = sharedNames(extractNames(c.reprText), extractNames(text)).length;
      const arcBonus = sameArc(c.reprText, text) || sameArc(c.seedText, text) ? 0.35 : 0;
      const combined = score + shared * 0.15 + arcBonus;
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
 * Merge near-duplicate + same-arc briefing stories into one item each,
 * keeping the first occurrence's place in the list. Title/body from newest
 * substance; sources combined.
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
      if (sameStoryGroup(primaryText, otherText)) {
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
    const lead = pickLeadStory(group) || primary;
    const title = stripOutletSuffix(lead.title).slice(0, 140);
    const body = mergeBodies(
      title,
      // Prefer lead body first so pickDistinctBlurb keeps newest substance when tied.
      [lead.body, lead.title, ...group.flatMap((s) => [s.body, s.title])]
    );
    const sources = dedupeSources(group.flatMap((s) => s.sources || []));
    const merged = {
      title: title || stripOutletSuffix(primary.title) || primary.title,
      body,
      sources,
    };
    const figures =
      lead.figures?.length
        ? lead.figures
        : group.map((s) => s.figures).find((f) => f?.length);
    if (figures?.length) merged.figures = figures;
    out.push(merged);
  }
  return out;
}

/**
 * At most one takeaway (or changed line) per developing arc / same event.
 * Preserves first-seen order.
 */
export function collapseTakeaways(lines, { max = 3 } = {}) {
  const out = [];
  for (const raw of lines || []) {
    const line = String(raw || "").replace(/\s+/g, " ").trim();
    if (!line) continue;
    if (out.some((prev) => sameStoryGroup(prev, line))) continue;
    out.push(line);
    if (out.length >= max) break;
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
