/**
 * Plain-language helpers for ordinary readers.
 * Deterministic; stays faithful to agenda/summary substance — no invented policy claims.
 */

const WELL_KNOWN = new Set([
  "נתניהו",
  "בנימין נתניהו",
  "בנט",
  "נפתלי בנט",
  "איזנקוט",
  "גדי איזנקוט",
  "גנץ",
  "בני גנץ",
  "לפיד",
  "יאיר לפיד",
  "סמוטריץ",
  "סמוטריץ'",
  "סמוטריץ׳",
  "בן גביר",
  "איתמר בן גביר",
  "דרעי",
  "אריה דרעי",
  "גולדקנופף",
  "הרצוג",
  "יצחק הרצוג",
  "טראמפ",
  "דונלד טראמפ",
  "חמאס",
  "חיזבאללה",
]);

/** Non-famous figures → short Hebrew role (first mention). Prefer omit over inventing. */
const ROLE_BY_NAME = [
  { re: /גיורא\s+לוי/u, name: "גיורא לוי", role: "מפקדו לשעבר של נפתלי בנט" },
  { re: /משה\s+הלל\s+הירש/u, name: "הרב משה הלל הירש", role: "המנהיג הרוחני של דגל התורה" },
  { re: /שגריר\s+ארה["״']?ב\s+באו["״']?ם/u, name: "שגריר ארה״ב באו״ם", role: "נציג ארצות הברית באומות המאוחדות" },
  { re: /חנמאל\s+דורפמן/u, name: "ח״כ חנמאל דורפמן", role: "חבר כנסת" },
  { re: /קדרי\s+סמארה/u, name: "קדרי סמארה", role: "נאשם בתיק רצח שסוקר בתקשורת" },
  { re: /נעם\s+תיבון/u, name: "נעם תיבון", role: "חבר כנסת מיש עתיד" },
  { re: /רם\s+בן[\s\-־]?ברק/u, name: "רם בן ברק", role: "חבר כנסת מיש עתיד" },
  { re: /בן[\s\-־]?שטרית/u, name: "ח״כ בן שטרית", role: "חבר כנסת מישראל ביתנו" },
  { re: /מלאדנוב|ניקולאי\s+מלאדנוב/u, name: "ניקולאי מלאדנוב", role: "נציג מועצת השלום לעזה" },
  { re: /גיורא\s+איילנד/u, name: "גיורא איילנד", role: "אלוף (מיל׳), ראש המל״ל לשעבר" },
  { re: /אביחי\s+מנדלבליט/u, name: "אביחי מנדלבליט", role: "היועץ המשפטי לממשלה לשעבר" },
  { re: /ינון\s+סרטל/u, name: "עו״ד ינון סרטל", role: "סגן פרקליט המדינה לשעבר" },
];

function clipOneLine(text, max = 120) {
  const clean = String(text || "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\.+$/u, "");
  if (!clean) return "";
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const last = cut.lastIndexOf(" ");
  return `${last > 40 ? cut.slice(0, last) : cut}…`;
}

const OUTLET_SUFFIX_RE =
  /(?:\s*[-–—|]\s*|\s+)(?:ynet|Ynet|וואלה|walla|Walla|מעריב|JPost|Jerusalem\s*Post|Haaretz|הארץ|גלובס|כאן(?:\s*11)?|Kan|Kan\s*11|ToI|Times\s*of\s*Israel|N12|חדשות\s*13|i24(?:news)?)\s*$/iu;

const OUTLET_INLINE_RE =
  /(?:^|[\s\-–—|])(?:ynet|Ynet|וואלה|walla|Walla|מעריב|JPost|Jerusalem\s*Post|Haaretz|הארץ|גלובס|כאן(?:\s*11)?|Kan|Kan\s*11|ToI|Times\s*of\s*Israel)(?=[\s\-–—|.,:;]|$)/giu;

/** Strip trailing (and mid-blurb) outlet / Google News source names. */
export function stripOutletSuffix(text) {
  let out = String(text || "").replace(/\s+/g, " ").trim();
  for (let i = 0; i < 3; i += 1) {
    const next = out.replace(OUTLET_SUFFIX_RE, "").trim();
    if (next === out) break;
    out = next;
  }
  // Drop inline outlet tokens left in the middle of title-echo descriptions.
  out = out.replace(OUTLET_INLINE_RE, " ").replace(/\s+/g, " ").trim();
  return out;
}

function normBlurbCompare(text) {
  return stripOutletSuffix(text)
    .replace(/[״"׳']/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** True when body is empty or merely repeats the title (exact / near / title+outlet). */
export function isTitleEcho(title, body) {
  const t = normBlurbCompare(title);
  const b = normBlurbCompare(body);
  if (!b) return true;
  if (!t) return false;
  if (b === t) return true;
  if (b.startsWith(t) && b.length <= t.length + 28) return true;
  if (t.startsWith(b) && t.length - b.length <= 28) return true;
  // Body is title with a few filler words only / near-paraphrase reorder.
  const tTok = new Set(t.split(" ").filter((w) => w.length > 2));
  const bTok = b.split(" ").filter((w) => w.length > 2);
  if (tTok.size >= 4 && bTok.length >= 3) {
    let hit = 0;
    for (const w of bTok) if (tTok.has(w)) hit += 1;
    const coverage = hit / Math.max(tTok.size, bTok.length);
    if (bTok.length <= tTok.size + 2 && hit / bTok.length >= 0.92) return true;
    if (coverage >= 0.85 && Math.abs(bTok.length - tTok.size) <= 4 && b.length <= t.length + 40) {
      return true;
    }
  }
  return false;
}

/** If blurb starts with the title, return the leftover substance (if any). */
function remainderAfterTitle(title, body) {
  const rawTitle = stripOutletSuffix(title);
  const rawBody = stripOutletSuffix(String(body || "").replace(/\s+/g, " ").trim());
  if (!rawTitle || !rawBody) return "";
  if (rawBody === rawTitle) return "";
  // Exact prefix strip (common when description echoes the headline then continues).
  if (rawBody.startsWith(rawTitle)) {
    return rawBody.slice(rawTitle.length).replace(/^[\s:–—\-.,]+/u, "").trim();
  }
  const t = normBlurbCompare(rawTitle);
  const b = normBlurbCompare(rawBody);
  if (b.startsWith(t) && b.length > t.length + 36) {
    // Approximate cut by character ratio on the raw body.
    const approx = Math.min(rawBody.length, Math.ceil((t.length / b.length) * rawBody.length) + 8);
    return rawBody.slice(approx).replace(/^[\s:–—\-.,]+/u, "").trim();
  }
  return "";
}

/** Strip Hebrew gershayim abbreviations (יו"ר, רה"מ) so quote-balance checks stay honest. */
function stripGershayimForQuotes(text) {
  return String(text || "").replace(/[\u05D0-\u05EA]{1,6}"[\u05D0-\u05EA]{1,3}(?![\u05D0-\u05EA])/gu, "X");
}

/** True when a narrative opening quote is still open (mid-quote). */
function hasUnbalancedNarrativeQuote(text) {
  const stripped = stripGershayimForQuotes(text).replace(/[«»„“”״]/gu, '"');
  return ((stripped.match(/"/g) || []).length) % 2 === 1;
}

/**
 * Hebrew tails that look like a finished sentence (…של.) but are RSS truncation junk.
 * Prefers rejecting / shortening over shipping dangling constructs.
 */
const DANGLING_TAIL_RE =
  /(?:^|\s)(?:של|כי|על|עם|את|או|אם|בין|אחרי|לפני|כמו|בלי|ללא|אל|מן|מאת|נגד|לצד|בפני|כלפי|אצל|לגבי|עבור|כדי|לאחר|תוך|מול|כל|רק|גם|עוד|אלא|אך|אבל|וגם|וכן|ש|ו)$/u;

/** True when blurb ends mid-construct (של. / incomplete quote / open clause). */
export function hasDanglingBlurbEnding(text) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return true;
  if (hasUnbalancedNarrativeQuote(clean)) return true;
  const core = clean.replace(/[.!?…]+$/u, "").trim();
  if (!core) return true;
  if (DANGLING_TAIL_RE.test(core)) return true;
  // Open clause markers with nothing after.
  if (/[:;–—\-]$/u.test(core)) return true;
  // "כי פניו" / "כי פניו של" after stripping של — \b is ASCII-only, so use (^|\s).
  if (/(?:^|\s)כי\s+(?:פני[וםןה]|פיה(?:ם|ן)?)(?:\s+של)?$/u.test(core)) return true;
  // Truncated open quote fragment: …ש"הניסוי (unbalanced quote usually catches; keep belt).
  if (/(?:^|\s)ש["״'][\p{L}\p{N}]{1,20}$/u.test(core)) return true;
  return false;
}

/** Collect sentence prefixes inside a window (balanced quotes only). */
function sentencePrefixes(window, { minLen = 48 } = {}) {
  const ends = [];
  const re = /[.!?…](?=["״»)'\]]*(?:\s|$))/gu;
  let m;
  while ((m = re.exec(window)) !== null) {
    let i = m.index + 1;
    while (i < window.length && /["״»)'\]]/u.test(window[i])) i += 1;
    const candidate = window.slice(0, i).trim();
    if (candidate.length < minLen) continue;
    if (hasUnbalancedNarrativeQuote(candidate)) continue;
    ends.push(candidate);
  }
  return ends;
}

/**
 * Clip to the last complete sentence within ~max chars.
 * Never cuts mid-sentence or mid-quote; never invents a trailing period on a fragment.
 * Also drops a trailing "sentence" that is still dangling junk (…פניו של.).
 */
export function clipToSentenceBudget(text, max = 280) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return "";
  const over = clean.length > max;
  const broken = hasUnbalancedNarrativeQuote(clean);
  const dangling = hasDanglingBlurbEnding(clean);
  if (!over && !broken && !dangling) return clean;

  const window = clean.slice(0, Math.min(clean.length, max));
  const ends = sentencePrefixes(window);
  // Prefer the longest non-dangling sentence prefix.
  for (let i = ends.length - 1; i >= 0; i -= 1) {
    if (!hasDanglingBlurbEnding(ends[i])) return ends[i];
  }

  // Soft fallback: word boundary only — do not append a fake sentence period.
  // If the result is still dangling, reject (caller may try another candidate).
  const space = window.lastIndexOf(" ");
  let soft = "";
  if (space > 80) {
    soft = window
      .slice(0, space)
      .replace(/[,:;–—\-.\s]+$/u, "")
      .trim();
  } else {
    soft = window.replace(/[,:;–—\-.\s]+$/u, "").trim();
  }
  if (soft && !hasDanglingBlurbEnding(soft) && !hasUnbalancedNarrativeQuote(soft)) {
    return soft;
  }
  // No usable complete sentence — reject rather than ship comma-chopped RSS junk.
  return "";
}

/**
 * Pick one short distinct blurb (~280 chars). Never returns a title echo.
 * Prefers real RSS/description substance; omits body if nothing distinct exists.
 * Truncates at a sentence boundary — never mid-sentence / mid-quote / dangling של.
 */
export function pickDistinctBlurb(title, candidates, max = 280) {
  const pool = [];
  for (const raw of candidates || []) {
    const cleaned = stripOutletSuffix(String(raw || "").replace(/\s+/g, " ").trim());
    if (!cleaned) continue;
    if (!isTitleEcho(title, cleaned)) {
      pool.push(cleaned);
      continue;
    }
    const rest = remainderAfterTitle(title, cleaned);
    if (rest && rest.length >= 36 && !isTitleEcho(title, rest)) pool.push(rest);
  }
  if (!pool.length) return "";
  // Prefer the densest distinct copy, not a concatenated mash — but skip dangling junk.
  pool.sort((a, b) => b.length - a.length || a.localeCompare(b, "he"));
  const midFirst = [...pool].filter((p) => p.length >= 48 && p.length <= 280);
  const ordered = [
    ...midFirst.sort((a, b) => b.length - a.length || a.localeCompare(b, "he")),
    ...pool.filter((p) => !midFirst.includes(p)),
  ];
  // De-dupe while preserving order.
  const seen = new Set();
  for (const candidate of ordered) {
    if (seen.has(candidate)) continue;
    seen.add(candidate);
    const pick = clipToSentenceBudget(candidate, max);
    if (!pick || pick.length < 36) continue;
    if (hasDanglingBlurbEnding(pick)) continue;
    if (isTitleEcho(title, pick)) continue;
    return pick;
  }
  return "";
}

function subjectFromCommitteeTitle(title) {
  const t = String(title || "").replace(/\s+/g, " ").trim();
  if (!t) return "";
  // Special committee named after a bill
  const billish = t.match(
    /הוו?עדה\s+המיוחדת\s+לדיון\s+ב(?:הצעת\s+)?(.+?)(?:\s*\(|\s*,?\s*התשפ|\s*$)/u
  );
  if (billish?.[1]) {
    return clipOneLine(billish[1].replace(/^הצעת\s+/u, "").trim(), 90);
  }
  // Generic committee name
  const bare = t
    .replace(/^הוו?עדה\s+(?:הזמנית|המיוחדת|לענייני|ל)\s*/u, "")
    .replace(/^הוו?עדה\s+/u, "")
    .trim();
  return clipOneLine(bare || t, 90);
}

/** Detect scrambled PDF scrapes (actors/scripts etc.) so they never ship as summary. */
function summaryLooksLikeJunk(text) {
  const flat = String(text || "")
    .replace(/\s+/g, " ")
    .trim();
  if (!flat) return true;
  if (/שחקנ|תסריט|תאורן|מקור הפקת|הפקה ישראלית|ליצירה שותפים|רק לא היא/u.test(flat)) {
    return true;
  }
  const tokens = flat.split(/\s+/).filter(Boolean);
  if (tokens.length >= 12) {
    const shorties = tokens.filter((t) => /^[\p{Script=Hebrew}]{1,2}$/u.test(t)).length;
    if (shorties / tokens.length > 0.22) return true;
  }
  const stops = (flat.match(/[.!?…]|׃/g) || []).length;
  if (flat.length > 180 && stops === 0 && !/^עדיין אין מסמכים|^אין חומרי רקע|^הכנה לקריאה/u.test(flat)) {
    return true;
  }
  return false;
}

/**
 * Soft empty copy when uploads are missing but agenda subject exists.
 * Hard empty only when there is truly no subject.
 */
export function softEmptySummary({ title, summary, agendaSubject }) {
  const prev = String(summary || "").trim();
  const subject = String(agendaSubject || subjectFromCommitteeTitle(title) || "").trim();
  if (prev && !/^אין חומרי רקע/u.test(prev) && !summaryLooksLikeJunk(prev)) return prev;
  if (subject) {
    return `עדיין אין מסמכים רשמיים; הנושא בסדר היום הוא ${subject}.`;
  }
  return "אין חומרי רקע";
}

/**
 * One-line Hebrew consequence gloss for a bill — faithful to name/gist substance.
 */
export function plainHeFromBill({ name, gist, fullName }) {
  const hay = `${name || ""} ${gist || ""} ${fullName || ""}`;
  const short = String(name || "")
    .replace(/\s+/g, " ")
    .trim();

  if (/ביטול\s+החוק/u.test(hay) && /יועמ|יועץ\s+המשפטי/u.test(hay)) {
    return "מקדמים ביטול חוק שפיצל את תפקיד היועמ״ש — מחזירים מבנה סמכויות קודם.";
  }
  if (/ביטול\s+החוק/u.test(hay) && /שפיט|בתי\s+המשפט/u.test(hay)) {
    return "מקדמים ביטול תיקון שנגע במערכת השפיטה — מחזירים מצב קודם בחוק.";
  }
  if (/ביטול\s+החוק/u.test(hay) && /תקשורת|שידור/u.test(hay)) {
    return "מקדמים ביטול חוק שידורים — משנים מחדש את כללי השוק והפיקוח.";
  }
  if (/ביטול\s+החוק/u.test(hay)) {
    const topic = short || "החוק";
    return `מקדמים ביטול חוק קיים בנושא ${clipOneLine(topic, 70)}.`;
  }
  if (/עיתונ/u.test(hay) && /הגנה|תקיפ/u.test(hay)) {
    return "מחמירים את ההגנה הפלילית על עיתונאים ואנשי צוות בעת מילוי התפקיד.";
  }
  if (/מילוא|מילואימניק/u.test(hay) && /השכר|דיור/u.test(hay)) {
    return "נותנים עדיפות בהשכרה ארוכת־טווח למשרתי מילואים לוחמים.";
  }
  if (/תקציב|מס\s|מסים|השקעות\s+הון|מס\s+חברות/u.test(hay)) {
    return `נוגע לכסף ציבורי או מיסוי: ${clipOneLine(gist || short, 85)}.`;
  }
  if (gist && !/^דיון\s+בהצעת\s+החוק/u.test(gist)) {
    return clipOneLine(`מהות ההצעה: ${gist}`, 120);
  }
  if (short) return clipOneLine(`הכנסת דנה בהצעת החוק בנושא ${short}`, 120);
  return "";
}

/**
 * One-line Hebrew consequence gloss for a committee item.
 */
export function plainHeFromCommittee({ title, summary, agendaNote }) {
  const subject = subjectFromCommitteeTitle(title);
  const hay = `${title || ""} ${summary || ""} ${agendaNote || ""}`;
  const soft = softEmptySummary({ title, summary });

  if (/ביטול\s+החוק/u.test(hay) && /יועמ|יועץ\s+המשפטי/u.test(hay)) {
    return "בוועדה מכינים את ביטול חוק פיצול היועמ״ש לשלבים הבאים בכנסת.";
  }
  if (/ביטול\s+החוק/u.test(hay) && /שפיט|בתי\s+המשפט/u.test(hay)) {
    return "בוועדה מכינים ביטול תיקוני שפיטה — צעד שמחזיר כללים קודמים במערכת המשפט.";
  }
  if (/ביטול\s+החוק/u.test(hay) && /תקשורת|שידור/u.test(hay)) {
    return "בוועדה דנים בביטול חוק השידורים — מה זה ישנה לשוק ולצופים.";
  }
  if (/פשיע|אלימות/u.test(hay) && /ערבית/u.test(hay)) {
    return "דיון בפשיעה ובאלימות בחברה הערבית — מה קורה לאנשים ולביטחון האישי.";
  }
  if (/תקומה|נגב|גליל|שיקום/u.test(hay) && /קיצוץ|תקציב/u.test(hay)) {
    return "נאבקים על תקציבי שיקום בנגב ובגליל — מה יישאר לתושבים.";
  }
  if (/תוכנית\s*550|תקאדום|(?:שוויון\s+חברתי.*(?:תקציב|חומש)|(?:תקציב|חומש).*שוויון\s+חברתי)/u.test(hay)) {
    return "עוקבים אחרי תקציבי תוכנית החומש לחברה הערבית — לאן הולך הכסף.";
  }
  if (/צווי\s+הריסה|פינויים|בדוא/u.test(hay)) {
    return "דיון בצווי הריסה ופינויים ביישובים בדואיים בנגב — מה קורה לתושבים.";
  }
  if (/מס\s+חברות|השקעות\s+הון|צו\s+לעידוד/u.test(hay)) {
    return `דיון בוועדה בכסף ובמיסוי: ${clipOneLine(subject || summary, 80)}.`;
  }
  if (summary && !/^אין חומרי רקע/u.test(summary) && !/^עדיין אין מסמכים/u.test(summary)) {
    // Prefer human stakes from substance, not logistics.
    const first = String(summary)
      .split(/(?<=[.!?…])\s+/u)[0]
      ?.replace(/\s+/g, " ")
      .trim();
    if (first && first.length >= 24 && !/הישיבה\s+תתקיים|בכפוף\s+לאישור/u.test(first)) {
      return clipOneLine(first, 120);
    }
  }
  if (subject) return clipOneLine(`על הפרק בוועדה: ${subject}`, 120);
  if (/^עדיין אין מסמכים/u.test(soft)) return soft;
  return "";
}

function takeawayFromText(text) {
  const clean = stripOutletSuffix(String(text || "").replace(/\s+/g, " ").trim());
  if (!clean) return "";
  // Soften procedural openers into stakes when obvious.
  if (/אישר(?:ה|ו)?\s+בקריאה\s+ראשונה/u.test(clean) && /ביטול/u.test(clean)) {
    return clipOneLine(clean.replace(/\s*-\s*.*$/u, ""), 110);
  }
  return clipOneLine(clean, 110);
}

/**
 * Candidate plain-Hebrew takeaways from changed[]/news (source order).
 * Exact-line dedupe only here; compose applies collapseTakeaways → ≤3, one per arc.
 */
export function buildTakeaways({ changed, stories }) {
  const out = [];
  const seen = new Set();
  const push = (raw) => {
    const line = takeawayFromText(raw);
    if (!line || seen.has(line)) return;
    seen.add(line);
    out.push(line);
  };
  for (const line of changed || []) {
    if (/^בכנסת\s*:/u.test(String(line || ""))) continue;
    if (/אין digest/u.test(String(line || ""))) continue;
    push(line);
  }
  for (const story of stories || []) {
    push(story?.title || story?.body);
  }
  return out;
}

/**
 * Simple map of the day: מליאה / ועדות / חדשות — one sentence each.
 */
export function buildDayMap({ stories, changed, plenary, committees }) {
  const newsFromChanged = (changed || []).find(
    (line) => line && !/^בכנסת\s*:/u.test(line) && !/אין digest/u.test(line)
  );
  const newsLead =
    takeawayFromText(newsFromChanged) ||
    takeawayFromText(stories?.[0]?.title) ||
    (stories?.length ? `יש ${stories.length} סיפורים מרכזיים מחלון החדשות.` : "אין עדיין סיכום חדשות לחלון אתמול.");

  let plenaryLine = "אין מליאה פתוחה ברשומות להיום.";
  if (plenary) {
    const n = (plenary.priorityBills || []).length + (plenary.otherBills || []).length;
    const time = plenary.time ? `ב־${plenary.time}` : "היום";
    if (n > 0) {
      plenaryLine = `במליאה ${time}: כ־${n} הצעות חוק על הפרק — מה שיאושר ישפיע על החוק בפועל.`;
    } else {
      plenaryLine = `מליאה מתוכננת ${time}; עדיין בלי רשימת הצעות מפורטת.`;
    }
  }

  let committeesLine = "אין ועדות פתוחות ברשומות להיום.";
  const list = committees || [];
  if (list.length) {
    const topics = list
      .map((c) => subjectFromCommitteeTitle(c.title) || plainHeFromCommittee(c))
      .filter(Boolean)
      .slice(0, 2);
    const tip = topics.length ? ` בין השאר: ${topics.join("; ")}.` : "";
    committeesLine = clipOneLine(`${list.length} ועדות פתוחות על הפרק.${tip}`, 140);
  }

  return {
    news: newsLead,
    plenary: plenaryLine,
    committees: committeesLine,
  };
}

/** Detect whether official copy already narrates what happened (not just agenda). */
export function looksLikeOutcomeText(text) {
  const t = String(text || "").replace(/\s+/g, " ").trim();
  if (!t || t.length < 28) return false;
  if (/^עדיין אין מסמכים|^אין חומרי רקע|^הנושא בסדר היום|^על הפרק בוועדה/u.test(t)) {
    return false;
  }
  // Future / logistics agenda tone — not an outcome.
  if (/^(הכנה לקריאה|הישיבה תתקיים|בכפוף לאישור|בוועדה מכינים|בוועדה דנים)/u.test(t)) {
    return false;
  }
  return /אישר(?:ה|ו)?|אושר(?:ה)?|הצביע(?:ה|ו)?|נדחתה?|הוחלט|סיימ(?:ה|ו)|דנ(?:ה|ו)\s+היום|לדברי|ממסרה?\s+הוועדה|הודעת\s+הדוברות/u.test(
    t
  );
}

/**
 * Agenda-subject framing when the sitting ended/cancelled but no official outcome text.
 * Never invents votes or decisions.
 */
export function agendaSubjectFraming(committee) {
  const subject =
    String(committee?.agendaSubject || "").trim() ||
    subjectFromCommitteeTitle(committee?.title) ||
    "";
  if (subject) {
    return `הנושא בסדר היום הוא ${clipOneLine(subject, 90)}.`;
  }
  return softEmptySummary(committee);
}

/**
 * Enrich a story with first-mention role only (no whyToday / «למה זה חשוב היום»).
 */
export function enrichStoryWho({ title, body, sources }) {
  const cleanTitle = stripOutletSuffix(title).slice(0, 140);
  const cleanBody = pickDistinctBlurb(cleanTitle, [body, title]);
  const text = `${cleanTitle} ${cleanBody}`;
  const figures = [];
  const seen = new Set();
  for (const entry of ROLE_BY_NAME) {
    if (!entry.re.test(text)) continue;
    if (WELL_KNOWN.has(entry.name)) continue;
    if (seen.has(entry.name)) continue;
    seen.add(entry.name);
    figures.push({
      name: entry.name,
      role: entry.role,
    });
  }
  const out = {
    title: cleanTitle || String(title || "").slice(0, 140),
    // Never ship a title-echo body — omit rather than repeat.
    body: cleanBody,
    sources,
  };
  if (figures.length) out.figures = figures;
  return out;
}

export function enrichBills(bills) {
  return (bills || []).map((b) => {
    if (typeof b === "string") {
      const plainHe = plainHeFromBill({ name: b, gist: "" });
      return plainHe ? { name: b, gist: b, plainHe } : b;
    }
    const plainHe = b.plainHe || plainHeFromBill(b);
    return plainHe ? { ...b, plainHe } : { ...b };
  });
}

/**
 * One coherent committee blurb for storage/UI — stakes first, no junk PDF scrapes.
 * Prefer plainHe when the scraped summary is logistics-only or garbage.
 */
export function coherentCommitteeSummary(committee) {
  const raw = String(committee?.summary || "").trim();
  const junk = summaryLooksLikeJunk(raw);
  const summary = softEmptySummary({
    ...committee,
    summary: junk ? "" : raw,
  });
  // Recompute plainHe from cleaned inputs so stale wrong glosses don't stick.
  const plainHe = plainHeFromCommittee({
    ...committee,
    summary,
    plainHe: undefined,
  });
  const logisticsOnly =
    summary && /^(הכנה לקריאה|הישיבה תתקיים|בכפוף לאישור)/u.test(summary);
  const softOnly = /^עדיין אין מסמכים|^אין חומרי רקע/u.test(summary);
  const weak = logisticsOnly || junk || softOnly || summary.length < 40;
  if (plainHe && weak) {
    if (committee?.agendaNote && /הסתייג|הצבע/u.test(committee.agendaNote)) {
      return `${plainHe} הישיבה מוקדשת להנמקת הסתייגויות ולהצבעות.`;
    }
    return plainHe;
  }
  // Good agenda/PDF substance already states topic + stakes — keep one block.
  if (summary.length > 420) {
    const cut = summary.slice(0, 420);
    const stop = cut.lastIndexOf(". ");
    return stop > 120 ? cut.slice(0, stop + 1).trim() : `${cut.replace(/[,\s]+$/u, "")}.`;
  }
  return summary || plainHe;
}

/**
 * Prefer official outcome copy when the session ended; else agenda subject — never invent.
 */
export function committeeCopyForState(committee) {
  const outcome = String(committee?.outcomeSummary || "").trim();
  const ended = Boolean(committee?.sessionEnded || committee?.cancelled);
  if (ended && outcome && looksLikeOutcomeText(outcome) && !summaryLooksLikeJunk(outcome)) {
    return outcome;
  }
  const raw = String(committee?.summary || "").trim();
  if (ended && looksLikeOutcomeText(raw) && !summaryLooksLikeJunk(raw)) {
    return raw;
  }
  if (ended) {
    return agendaSubjectFraming({ ...committee, summary: "" });
  }
  return coherentCommitteeSummary(committee);
}

export function enrichCommittee(committee) {
  const summary = committeeCopyForState(committee);
  // When ended without outcome, avoid future-tense "מכינים/דנים" glosses.
  const ended = Boolean(committee?.sessionEnded || committee?.cancelled);
  let plainHe = plainHeFromCommittee({ ...committee, summary, plainHe: undefined });
  if (ended && plainHe && /מכינים|דנים ב/u.test(plainHe) && !looksLikeOutcomeText(summary)) {
    plainHe = agendaSubjectFraming(committee);
  }
  return {
    ...committee,
    summary,
    ...(plainHe ? { plainHe } : {}),
  };
}

export { subjectFromCommitteeTitle, ROLE_BY_NAME, WELL_KNOWN };
