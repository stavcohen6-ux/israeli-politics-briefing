(() => {
  const WEEKDAYS = ["יום ראשון", "יום שני", "יום שלישי", "יום רביעי", "יום חמישי", "יום שישי", "יום שבת"];
  const INTEREST_STORAGE_KEY = "tadrikh-interest-topics";
  const TOPICS = [
    {
      id: "security",
      label: "ביטחון",
      patterns: [
        /ביטחון/u,
        /צה["״']?ל/u,
        /חמאס/u,
        /חיזבאללה/u,
        /איראן/u,
        /עזה/u,
        /רקטות?/u,
        /תקיפ/u,
        /מיגון/u,
        /גיוס/u,
        /שירות ביטחון/u,
        /מחבל/u,
        /טרור/u,
        /כיפת ברזל/u,
        /מבצע/u,
        /חטופ/u,
        /רפיח/u,
        /לבנון/u,
        /סוריה/u,
        /יירוט/u,
        /פשיעה.*ערבית|אלימות.*ערבית/u,
      ],
    },
    {
      id: "law",
      label: "משפט וחוקה",
      patterns: [
        /משפט/u,
        /חוק[-־]?יסוד/u,
        /חוקה/u,
        /יועמ["״']?ש/u,
        /יועץ המשפטי/u,
        /בג["״']?ץ/u,
        /בית המשפט/u,
        /השפיטה/u,
        /פרקליט/u,
        /כתב אישום/u,
        /חקיר/u,
        /שופט/u,
        /משטרה/u,
        /הפיכה/u,
        /שפיט/u,
        /ועדת חקירה/u,
        /תיק(?:ים)?\s*\d{3,4}/u,
        /נשיא(?:ת)? העליון/u,
      ],
    },
    {
      id: "economy",
      label: "כלכלה",
      patterns: [
        /כלכל/u,
        /תקציב/u,
        /מס(?:ים| )\b/u,
        /מס\s/u,
        /כספים/u,
        /השקע/u,
        /יוקר המחיה/u,
        /אינפלצ/u,
        /בנק/u,
        /שכר/u,
        /מענק/u,
        /מימון/u,
        /תעסוק/u,
        /שוק/u,
        /עסקים/u,
        /מסים/u,
        /מעמ/u,
        /דיור/u,
        /נדל["״']ן/u,
        /קיצוץ/u,
        /תקציבי/u,
      ],
    },
    {
      id: "society",
      label: "חברה ורווחה",
      patterns: [
        /חברה/u,
        /רווח/u,
        /חינוך/u,
        /בריאות/u,
        /דיור ציבורי/u,
        /קצבאות?/u,
        /ביטוח לאומי/u,
        /שוויון/u,
        /רווחה/u,
        /נשים/u,
        /ילדים/u,
        /נכים|נכות/u,
        /פנסיה/u,
        /עובדים/u,
        /הסברה חברת/u,
        /אוכלוסי/u,
        /שיקום/u,
        /מפונ/u,
        /נגב|גליל/u,
        /ערבית/u,
        /חרד/u,
      ],
    },
    {
      id: "coalition",
      label: "פוליטיקה קואליציונית",
      patterns: [
        /קואליצ/u,
        /ממשל/u,
        /הקמת ממשלה/u,
        /מו["״']מ/u,
        /הסכם קואליציוני/u,
        /אופוזיצ/u,
        /מפלג/u,
        /ראש הממשלה/u,
        /נתניהו/u,
        /איזנקוט/u,
        /בנט/u,
        /ליכוד/u,
        /יהדות התורה/u,
        /ש["״']?ס/u,
        /יש עתיד/u,
        /ישר[!！]?/u,
        /חלוקת התיק/u,
        /גוש/u,
        /השבע/u,
        /ח["״']?כים/u,
        /בחירות/u,
        /כנסת.*ממשל|ממשל.*כנסת/u,
      ],
    },
    {
      id: "foreign",
      label: "מדיניות חוץ",
      patterns: [
        /מדיניות חוץ/u,
        /ארה["״']?ב|אמריק/u,
        /טראמפ/u,
        /או["״']ם/u,
        /שגריר/u,
        /דיפלומט/u,
        /הסכמי אברהם/u,
        /מצרים|ירדן|סעודי/u,
        /אירופה|בריטניה|צרפת|גרמניה/u,
        /בינלאומ/u,
        /סנקצי/u,
        /בית הלבן/u,
        /מזכיר המדינה/u,
        /שלום/u,
        /נורמליז/u,
        /וושינגטון/u,
      ],
    },
  ];

  const app = document.getElementById("app");
  const select = document.getElementById("date-select");
  let loadToken = 0;
  let selectedTopics = loadSelectedTopics();

  function loadSelectedTopics() {
    try {
      const raw = localStorage.getItem(INTEREST_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const allowed = new Set(TOPICS.map((topic) => topic.id));
      return [...new Set(parsed.filter((id) => allowed.has(id)))];
    } catch {
      return [];
    }
  }

  function saveSelectedTopics(ids) {
    selectedTopics = [...new Set(ids)];
    try {
      localStorage.setItem(INTEREST_STORAGE_KEY, JSON.stringify(selectedTopics));
    } catch {
      /* ignore quota / private mode */
    }
  }

  function topicById(id) {
    return TOPICS.find((topic) => topic.id === id);
  }

  function matchingTopicIds(text) {
    const haystack = String(text || "");
    if (!haystack.trim()) return [];
    return TOPICS.filter((topic) => topic.patterns.some((pattern) => pattern.test(haystack))).map(
      (topic) => topic.id
    );
  }

  function matchesSelection(text) {
    if (!selectedTopics.length) return false;
    const ids = matchingTopicIds(text);
    return selectedTopics.some((id) => ids.includes(id));
  }

  function selectedMatchLabels(text) {
    if (!selectedTopics.length) return [];
    const matched = new Set(matchingTopicIds(text));
    return selectedTopics
      .filter((id) => matched.has(id))
      .map((id) => topicById(id)?.label)
      .filter(Boolean);
  }

  function renderTopicTags(text) {
    const labels = selectedMatchLabels(text);
    if (!labels.length) return "";
    return `<span class="topic-tags" aria-label="תחומים רלוונטיים">${labels
      .map((label) => `<span class="topic-tag">${escapeHtml(label)}</span>`)
      .join("")}</span>`;
  }

  function storyText(story) {
    return `${story?.title || ""} ${story?.body || ""}`;
  }

  function committeeText(committee) {
    return `${committee?.title || ""} ${committee?.summary || ""} ${committee?.agendaNote || ""}`;
  }

  function billText(bill) {
    if (typeof bill === "string") return bill;
    return `${bill?.name || ""} ${bill?.gist || ""} ${bill?.plainHe || ""}`;
  }

  function committeeSubjectFromTitle(title) {
    const t = String(title || "").replace(/\s+/g, " ").trim();
    if (!t) return "";
    const billish = t.match(
      /הוו?עדה\s+המיוחדת\s+לדיון\s+ב(?:הצעת\s+)?(.+?)(?:\s*\(|\s*,?\s*התשפ|\s*$)/u
    );
    if (billish?.[1]) {
      return billish[1].replace(/^הצעת\s+/u, "").trim().slice(0, 90);
    }
    return t
      .replace(/^הוו?עדה\s+(?:הזמנית|המיוחדת|לענייני|ל)\s*/u, "")
      .replace(/^הוו?עדה\s+/u, "")
      .trim()
      .slice(0, 90);
  }

  function looksLikeGibberish(text) {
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
    if (
      flat.length > 180 &&
      stops === 0 &&
      !/^עדיין אין מסמכים|^אין חומרי רקע|^הכנה לקריאה/u.test(flat)
    ) {
      return true;
    }
    return false;
  }

  function softEmptySummary(committee) {
    const prev = String(committee?.summary || "").trim();
    const subject = committeeSubjectFromTitle(committee?.title);
    if (prev && !/^אין חומרי רקע/u.test(prev) && !looksLikeGibberish(prev)) return prev;
    if (subject) return `עדיין אין מסמכים רשמיים; הנושא בסדר היום הוא ${subject}.`;
    return "אין חומרי רקע";
  }

  /** One coherent committee blurb — no במילים פשוטות / פרטים split. */
  function coherentCommitteeSummary(committee) {
    const raw = String(committee?.summary || "").trim();
    const junk = looksLikeGibberish(raw);
    const summary = softEmptySummary({ ...committee, summary: junk ? "" : raw });
    const plain = plainHeFromCommitteeClient({ ...committee, summary, plainHe: undefined });
    const logisticsOnly =
      summary && /^(הכנה לקריאה|הישיבה תתקיים|בכפוף לאישור)/u.test(summary);
    const softOnly = /^עדיין אין מסמכים|^אין חומרי רקע/u.test(summary);
    const weak = logisticsOnly || junk || softOnly || summary.length < 40;
    if (plain && weak) {
      if (committee?.agendaNote && /הסתייג|הצבע/u.test(committee.agendaNote)) {
        return `${plain} הישיבה מוקדשת להנמקת הסתייגויות ולהצבעות.`;
      }
      return plain;
    }
    if (summary.length > 420) {
      const cut = summary.slice(0, 420);
      const stop = cut.lastIndexOf(". ");
      return stop > 120 ? cut.slice(0, stop + 1).trim() : `${cut.replace(/[,\s]+$/u, "")}.`;
    }
    return summary || plain;
  }

  const OUTLET_SUFFIX_RE =
    /(?:\s*[-–—|]\s*|\s+)(?:ynet|Ynet|וואלה|walla|Walla|מעריב|JPost|Jerusalem\s*Post|Haaretz|הארץ|גלובס|כאן(?:\s*11)?|Kan|Kan\s*11|ToI|Times\s*of\s*Israel|N12|חדשות\s*13|i24(?:news)?)\s*$/iu;

  function stripOutletSuffix(text) {
    let out = String(text || "")
      .replace(/\s+/g, " ")
      .trim();
    for (let i = 0; i < 3; i += 1) {
      const next = out.replace(OUTLET_SUFFIX_RE, "").trim();
      if (next === out) break;
      out = next;
    }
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

  function isTitleEcho(title, body) {
    const t = normBlurbCompare(title);
    const b = normBlurbCompare(body);
    if (!b) return true;
    if (!t) return false;
    if (b === t) return true;
    if (b.startsWith(t) && b.length <= t.length + 28) return true;
    if (t.startsWith(b) && t.length - b.length <= 28) return true;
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

  function remainderAfterTitle(title, body) {
    const rawTitle = stripOutletSuffix(title);
    const rawBody = stripOutletSuffix(String(body || "").replace(/\s+/g, " ").trim());
    if (!rawTitle || !rawBody || rawBody === rawTitle) return "";
    if (rawBody.startsWith(rawTitle)) {
      return rawBody.slice(rawTitle.length).replace(/^[\s:–—\-.,]+/u, "").trim();
    }
    return "";
  }

  function stripGershayimForQuotes(text) {
    return String(text || "").replace(/[\u05D0-\u05EA]{1,6}"[\u05D0-\u05EA]{1,3}(?![\u05D0-\u05EA])/gu, "X");
  }

  function hasUnbalancedNarrativeQuote(text) {
    const stripped = stripGershayimForQuotes(text).replace(/[«»„“”״]/gu, '"');
    return ((stripped.match(/"/g) || []).length) % 2 === 1;
  }

  const DANGLING_TAIL_RE =
    /(?:^|\s)(?:של|כי|על|עם|את|או|אם|בין|אחרי|לפני|כמו|בלי|ללא|אל|מן|מאת|נגד|לצד|בפני|כלפי|אצל|לגבי|עבור|כדי|לאחר|תוך|מול|כל|רק|גם|עוד|אלא|אך|אבל|וגם|וכן|ש|ו)$/u;

  /** True when blurb ends mid-construct (של. / incomplete quote / open clause). */
  function hasDanglingBlurbEnding(text) {
    const clean = String(text || "").replace(/\s+/g, " ").trim();
    if (!clean) return true;
    if (hasUnbalancedNarrativeQuote(clean)) return true;
    const core = clean.replace(/[.!?…]+$/u, "").trim();
    if (!core) return true;
    if (DANGLING_TAIL_RE.test(core)) return true;
    if (/[:;–—\-]$/u.test(core)) return true;
    // \b is ASCII-only — use (^|\s) for Hebrew.
    if (/(?:^|\s)כי\s+(?:פני[וםןה]|פיה(?:ם|ן)?)(?:\s+של)?$/u.test(core)) return true;
    if (/(?:^|\s)ש["״'][\p{L}\p{N}]{1,20}$/u.test(core)) return true;
    return false;
  }

  function sentencePrefixes(window, minLen = 48) {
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

  /** Clip to last complete sentence within ~max; never mid-sentence / mid-quote / dangling של. */
  function clipToSentenceBudget(text, max = 280) {
    const clean = String(text || "").replace(/\s+/g, " ").trim();
    if (!clean) return "";
    const over = clean.length > max;
    const broken = hasUnbalancedNarrativeQuote(clean);
    const dangling = hasDanglingBlurbEnding(clean);
    if (!over && !broken && !dangling) return clean;

    const window = clean.slice(0, Math.min(clean.length, max));
    const ends = sentencePrefixes(window);
    for (let i = ends.length - 1; i >= 0; i -= 1) {
      if (!hasDanglingBlurbEnding(ends[i])) return ends[i];
    }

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

  function pickDistinctBlurb(title, candidates, max = 280) {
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
    pool.sort((a, b) => b.length - a.length || a.localeCompare(b, "he"));
    const midFirst = [...pool].filter((p) => p.length >= 48 && p.length <= 280);
    const ordered = [
      ...midFirst.sort((a, b) => b.length - a.length || a.localeCompare(b, "he")),
      ...pool.filter((p) => !midFirst.includes(p)),
    ];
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

  function cleanSourceLabel(label, url) {
    let out = String(label || "")
      .replace(/\s*דרך\s+Google\s+News\s*/giu, " ")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/\s*[—–-]\s*.*$/u, "")
      .trim();
    if (/^כאן(?:\s*11)?$/u.test(out)) out = "כאן";
    if (/^times\s*of\s*israel$/iu.test(out) || /^toi$/iu.test(out)) out = "ToI";
    if (/^haaretz$/iu.test(out)) out = "הארץ";
    if (/^jerusalem\s*post$/iu.test(out)) out = "JPost";
    // Prefer a real publisher host; for Google News URLs keep the cleaned outlet label.
    const fromUrl = outletLabelFromHost(url);
    if (fromUrl) return fromUrl;
    if (out && !/google\s*news/iu.test(out) && out !== "מקור") return out;
    return out || "מקור";
  }

  function outletLabelFromHost(url) {
    try {
      const host = new URL(url).hostname.toLowerCase();
      if (host.includes("news.google.com")) return "";
      if (host.includes("ynet.co.il")) return "ynet";
      if (host.includes("walla.co.il")) return "walla";
      if (host.includes("maariv.co.il")) return "מעריב";
      if (host.includes("haaretz.")) return "הארץ";
      if (host.includes("globes.co.il")) return "גלובס";
      if (host.includes("jpost.com")) return "JPost";
      if (host.includes("timesofisrael.com")) return "ToI";
      if (host.includes("kan.org.il")) return "כאן";
    } catch {
      /* ignore */
    }
    return "";
  }

  function outletLabelFromUrl(url, fallback) {
    return outletLabelFromHost(url) || cleanSourceLabel(fallback, url);
  }

  const FIGURE_ROLES = [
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
  const HOUSEHOLD_NAMES = new Set([
    "נתניהו",
    "בנימין נתניהו",
    "בנט",
    "נפתלי בנט",
    "איזנקוט",
    "גדי איזנקוט",
    "גנץ",
    "לפיד",
    "סמוטריץ",
    "בן גביר",
    "דרעי",
    "הרצוג",
    "טראמפ",
    "דונלד טראמפ",
    "חמאס",
    "חיזבאללה",
  ]);

  function enrichFiguresFromText(story) {
    if (story?.figures?.length) return story.figures;
    const text = `${story?.title || ""} ${story?.body || ""}`;
    const figures = [];
    const seen = new Set();
    for (const entry of FIGURE_ROLES) {
      if (!entry.re.test(text)) continue;
      if (HOUSEHOLD_NAMES.has(entry.name) || seen.has(entry.name)) continue;
      seen.add(entry.name);
      figures.push({ name: entry.name, role: entry.role });
    }
    return figures;
  }

  function looksLikeOutcomeText(text) {
    const t = String(text || "").replace(/\s+/g, " ").trim();
    if (!t || t.length < 28) return false;
    if (/^עדיין אין מסמכים|^אין חומרי רקע|^הנושא בסדר היום|^על הפרק בוועדה/u.test(t)) {
      return false;
    }
    if (/^(הכנה לקריאה|הישיבה תתקיים|בכפוף לאישור|בוועדה מכינים|בוועדה דנים)/u.test(t)) {
      return false;
    }
    return /אישר(?:ה|ו)?|אושר(?:ה)?|הצביע(?:ה|ו)?|נדחתה?|הוחלט|סיימ(?:ה|ו)|דנ(?:ה|ו)\s+היום|לדברי|הודעת\s+הדוברות/u.test(
      t
    );
  }

  function agendaSubjectFramingClient(committee) {
    const subject = committeeSubjectFromTitle(committee?.title);
    if (subject) return `הנושא בסדר היום הוא ${subject}.`;
    return softEmptySummary(committee);
  }

  function parseKnessetLocalMs(iso) {
    const raw = String(iso || "").trim();
    if (!raw) return NaN;
    if (/Z$|[+-]\d{2}:\d{2}$/.test(raw)) return Date.parse(raw);
    const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/);
    if (!m) return Date.parse(raw);
    const month = Number(m[2]);
    const offset = month >= 4 && month <= 10 ? "+03:00" : "+02:00";
    return Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] || "00"}${offset}`);
  }

  function plainHeFromBillClient(bill) {
    if (!bill) return "";
    if (typeof bill === "string") {
      const split = bill.split(/\s+[—–-]\s+/u);
      return plainHeFromBillClient({ name: split[0], gist: split.slice(1).join(" — ") });
    }
    if (bill.plainHe) return bill.plainHe;
    const hay = `${bill.name || ""} ${bill.gist || ""}`;
    if (/ביטול\s+החוק/u.test(hay) && /יועמ|יועץ\s+המשפטי/u.test(hay)) {
      return "מקדמים ביטול חוק שפיצל את תפקיד היועמ״ש — מחזירים מבנה סמכויות קודם.";
    }
    if (/ביטול\s+החוק/u.test(hay) && /שפיט|בתי\s+המשפט/u.test(hay)) {
      return "מקדמים ביטול תיקון שנגע במערכת השפיטה — מחזירים מצב קודם בחוק.";
    }
    if (/ביטול\s+החוק/u.test(hay) && /תקשורת|שידור/u.test(hay)) {
      return "מקדמים ביטול חוק שידורים — משנים מחדש את כללי השוק והפיקוח.";
    }
    if (/ביטול\s+החוק/u.test(hay) && bill.name) {
      return `מקדמים ביטול חוק קיים בנושא ${String(bill.name).slice(0, 70)}.`;
    }
    if (bill.gist && !/^דיון\s+בהצעת\s+החוק/u.test(bill.gist)) {
      return `מהות ההצעה: ${String(bill.gist).slice(0, 100)}`;
    }
    if (bill.name) return `הכנסת דנה בהצעת החוק בנושא ${String(bill.name).slice(0, 80)}`;
    return "";
  }

  function plainHeFromCommitteeClient(committee) {
    if (committee?.plainHe) return committee.plainHe;
    const summary = softEmptySummary(committee);
    const hay = `${committee?.title || ""} ${summary} ${committee?.agendaNote || ""}`;
    const subject = committeeSubjectFromTitle(committee?.title);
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
    if (summary && !/^אין חומרי רקע/u.test(summary) && !/^עדיין אין מסמכים/u.test(summary)) {
      const first = String(summary)
        .split(/(?<=[.!?…])\s+/u)[0]
        ?.replace(/\s+/g, " ")
        .trim();
      if (first && first.length >= 24 && !/הישיבה\s+תתקיים|בכפוף\s+לאישור/u.test(first)) {
        return first.length > 120 ? `${first.slice(0, 117)}…` : first;
      }
    }
    if (subject) return `על הפרק בוועדה: ${subject}`;
    return "";
  }

  function ensureTakeaways(data) {
    const candidates = [];
    const push = (raw) => {
      const line = stripOutletSuffix(String(raw || "")).trim();
      if (!line || /^בכנסת\s*:/u.test(line) || /אין digest/u.test(line)) return;
      if (candidates.includes(line)) return;
      candidates.push(line.length > 110 ? `${line.slice(0, 107)}…` : line);
    };
    if (Array.isArray(data?.takeaways) && data.takeaways.length) {
      for (const line of data.takeaways) push(line);
    }
    for (const line of data?.changed || []) push(line);
    for (const story of data?.stories || []) push(story?.title);
    // At most one takeaway per developing arc / same event.
    const out = [];
    for (const line of candidates) {
      if (out.some((prev) => sameStoryGroup(prev, line))) continue;
      out.push(line);
      if (out.length >= 3) break;
    }
    return out;
  }

  function ensureDayMap(data) {
    if (data?.dayMap?.news || data?.dayMap?.plenary || data?.dayMap?.committees) {
      return {
        news: data.dayMap.news || "",
        plenary: data.dayMap.plenary || "",
        committees: data.dayMap.committees || "",
      };
    }
    const takeaways = ensureTakeaways(data);
    const stories = data?.stories || [];
    const news =
      takeaways[0] ||
      (stories.length ? `יש ${stories.length} סיפורים מרכזיים מחלון החדשות.` : "אין עדיין סיכום חדשות לחלון אתמול.");
    let plenary = "אין מליאה פתוחה ברשומות להיום.";
    if (data?.plenary) {
      const n =
        (data.plenary.priorityBills || []).length + (data.plenary.otherBills || []).length;
      const time = data.plenary.time ? `ב־${data.plenary.time}` : "היום";
      plenary =
        n > 0
          ? `במליאה ${time}: כ־${n} הצעות חוק על הפרק — מה שיאושר ישפיע על החוק בפועל.`
          : `מליאה מתוכננת ${time}; עדיין בלי רשימת הצעות מפורטת.`;
    }
    const list = data?.committees || [];
    let committees = "אין ועדות פתוחות ברשומות להיום.";
    if (list.length) {
      const tips = list
        .map((c) => committeeSubjectFromTitle(c.title) || plainHeFromCommitteeClient(c))
        .filter(Boolean)
        .slice(0, 2);
      const tip = tips.length ? ` בין השאר: ${tips.join("; ")}.` : "";
      committees = `${list.length} ועדות פתוחות על הפרק.${tip}`.slice(0, 140);
    }
    return { news, plenary, committees };
  }

  function renderPlainLine(plainHe) {
    // Plenary bills still get a short gloss; no "במילים פשוטות" badge (committee cards use one block).
    if (!plainHe) return "";
    return `<p class="plain-he">${escapeHtml(plainHe)}</p>`;
  }

  function renderFigures(figures) {
    if (!figures?.length) return "";
    // Name + role only — never show whyToday / «למה זה חשוב היום» even if JSON still has it.
    return `<ul class="figures" aria-label="מי זה">${figures
      .map((fig) => {
        const role = fig.role ? ` — ${escapeHtml(fig.role)}` : "";
        return `<li><strong>${escapeHtml(fig.name)}</strong>${role}</li>`;
      })
      .join("")}</ul>`;
  }

  /** Match takeaways using linked story text so short bullets highlight like their סיפור. */
  function takeawayTopicText(line, data) {
    const texts = [String(line || "")];
    const needle = stripOutletSuffix(line);
    if (!needle) return texts.join(" ");
    for (const story of data?.stories || []) {
      const title = stripOutletSuffix(story?.title || "");
      const full = storyText(story);
      if (!title && !full) continue;
      const linked =
        (title &&
          (needle === title ||
            needle.startsWith(title.slice(0, 36)) ||
            title.startsWith(needle.slice(0, 36)))) ||
        sameStoryGroup(needle, full);
      if (linked) texts.push(full);
    }
    return texts.join(" ");
  }

  function renderTakeaways(data) {
    const lines = ensureTakeaways(data);
    if (!lines.length) return "";
    return `
      <section class="section takeaways" aria-labelledby="takeaways-title">
        <h2 id="takeaways-title">3 נקודות חשובות</h2>
        <ol class="takeaway-list">
          ${lines
            .map((line) => {
              const text = takeawayTopicText(line, data);
              const matched = matchesSelection(text);
              return `<li class="${matched ? "topic-match" : ""}">${escapeHtml(line)}${renderTopicTags(text)}</li>`;
            })
            .join("")}
        </ol>
      </section>`;
  }

  function renderDayMap() {
    // מפת היום removed — phone UI is only אתמול + היום (plus optional top takeaways).
    return "";
  }

  function jerusalemNow() {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jerusalem",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const get = (type) => parts.find((p) => p.type === type).value;
    return `${get("year")}-${get("month")}-${get("day")}`;
  }

  function parseYmd(ymd) {
    const [y, m, d] = ymd.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  }

  function formatYmd(date) {
    const y = date.getUTCFullYear();
    const m = String(date.getUTCMonth() + 1).padStart(2, "0");
    const d = String(date.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function formatHe(ymd) {
    const dt = parseYmd(ymd);
    const weekday = WEEKDAYS[dt.getUTCDay()];
    const [y, m, d] = ymd.split("-");
    return `${weekday} · ${d}.${m}.${y}`;
  }

  function previousYmd(ymd) {
    const dt = parseYmd(ymd);
    dt.setUTCDate(dt.getUTCDate() - 1);
    return formatYmd(dt);
  }

  function newsDateFor(data) {
    if (data?.newsDate && /^\d{4}-\d{2}-\d{2}$/.test(data.newsDate)) return data.newsDate;
    if (data?.date) return previousYmd(data.date);
    return previousYmd(jerusalemNow());
  }

  function decodeText(value) {
    let text = String(value ?? "");
    const named = {
      nbsp: " ",
      amp: "&",
      lt: "<",
      gt: ">",
      quot: '"',
      apos: "'",
      hellip: "…",
      mdash: "—",
      ndash: "–",
    };
    for (let pass = 0; pass < 3; pass += 1) {
      const next = text
        .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
          const code = Number.parseInt(hex, 16);
          if (code === 0xa0) return " ";
          if (!Number.isFinite(code) || code < 32 || code > 0x10ffff) return "";
          return String.fromCodePoint(code);
        })
        .replace(/&#(\d+);/g, (_, num) => {
          const code = Number.parseInt(num, 10);
          if (code === 160) return " ";
          if (!Number.isFinite(code) || code < 32 || code > 0x10ffff) return "";
          return String.fromCodePoint(code);
        })
        .replace(/&([a-zA-Z]+);/g, (match, name) => named[name.toLowerCase()] ?? match);
      if (next === text) break;
      text = next;
    }
    return text.replace(/\u00a0/g, " ").replace(/[ \t]{2,}/g, " ");
  }

  function escapeHtml(value) {
    return decodeText(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  function link(label, url) {
    return `<a href="${escapeHtml(url)}" rel="noopener noreferrer" target="_blank">${escapeHtml(label)}</a>`;
  }

  function dayOptions() {
    const today = parseYmd(jerusalemNow());
    const days = [];
    for (let i = 0; i < 7; i += 1) {
      const d = new Date(today);
      d.setUTCDate(today.getUTCDate() - i);
      days.push(formatYmd(d));
    }
    return days;
  }

  function fillDateSelect(selected) {
    const days = dayOptions();
    select.innerHTML = days
      .map((ymd) => {
        const label = formatHe(ymd);
        const isSelected = ymd === selected ? " selected" : "";
        return `<option value="${ymd}"${isSelected}>${label}</option>`;
      })
      .join("");
  }

  function renderSources(sources) {
    if (!sources?.length) return "";
    const seenUrl = new Set();
    const seenLabel = new Set();
    const items = [];
    for (const s of sources) {
      if (!s?.url) continue;
      const href = s.originalUrl || s.url;
      const label = cleanSourceLabel(s.label, href);
      if (seenUrl.has(href) || seenLabel.has(label)) continue;
      seenUrl.add(href);
      seenLabel.add(label);
      items.push(`<li>${link(label, href)}</li>`);
      if (items.length >= 6) break;
    }
    if (!items.length) return "";
    return `<ul class="sources">${items.join("")}</ul>`;
  }

  /** Collapse repeated «חומר רקע» into one link or “N מסמכים”. */
  function renderBackgroundLinks(background) {
    const docs = [];
    const seenUrl = new Set();
    for (const doc of background || []) {
      if (!doc?.url || seenUrl.has(doc.url)) continue;
      seenUrl.add(doc.url);
      docs.push({
        label: String(doc.label || "חומר רקע").replace(/\s*-\s*.*$/u, "").trim() || "חומר רקע",
        url: doc.url,
      });
    }
    if (!docs.length) return "";
    if (docs.length === 1) {
      return ` · ${link(docs[0].label, docs[0].url)}`;
    }
    const generic = docs.every((d) => /^(חומר רקע|מסמך רקע)$/u.test(d.label));
    const allSameLabel = docs.every((d) => d.label === docs[0].label);
    if (generic || allSameLabel) {
      const links = docs.map((d, i) => `<li>${link(`מסמך ${i + 1}`, d.url)}</li>`).join("");
      return ` · <details class="bg-docs"><summary>${docs.length} מסמכים</summary><ul class="sources">${links}</ul></details>`;
    }
    return ` · רקע: ${docs.map((d) => link(d.label, d.url)).join(" · ")}`;
  }

  /** Client-side same-event + same-arc merge so published JSON collapses progressing duplicates. */
  const STORY_MERGE_STOP = new Set([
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
  ]);
  const STORY_NAME_RE =
    /נתניהו|בנט|איזנקוט|אייזנקוט|גנץ|לפיד|סמוטריץ(?:׳|')?|בן[\s\-־]?גביר|טראמפ|ביידן|הרצוג|גולדקנופף|דרעי|חמאס|חיזבאללה|איראן|עזה|וושינגטון|בית[\s\-־]?הלבן/giu;
  const STORY_CALL_RE = /שוחח|שיח[הת]|דנ[ויו]|מסרה?|טלפון|פגישה|שיחת/u;
  const STORY_SIDEBAR_RE = /בורסה|מניות|שוק\s+ההון/u;
  const STORY_THREAT_HEAD_RE = /איומ|רדיפה\s+מחפירה|רצח|הצתת/u;
  const STORY_DIPLO_HEAD_RE = /טראמפ|וושינגטון|בית[\s\-־]?הלבן|F-?35|שגריר\s+ארה/u;
  const STORY_CHANGE_BLOC_RE =
    /בנט|גוש\s+(?:השינוי|איזנקוט)|ממשלת\s+שינוי|סיעת\s+ביחד|מפלגת\s+ביחד|ישר[\s\-־]יחד|ראשי\s+(?:ה)?גוש|המשותפת|פוטש|מרד(?:ו|ים)?/u;
  const STORY_FORMATION_RE =
    /מו["״]?מ|משא\s*ו\s*מתן|הקמת\s+ממשל|הרכבת\s+ממשל|ממשלת\s+שינוי|קואליצ|ראשי\s+(?:ה)?גוש|פגיש(?:ת|ה)\s+ראשי|תיק(?:ים)?|מנדט|המשותפת|פוטש|מרד|ממשלה\s+ש(?:תישען|נשענת)|להקים\s+ממשל/u;
  const STORY_DOMESTIC_OVERRIDE_RE =
    /גוש\s+(?:השינוי|איזנקוט)|ראשי\s+(?:ה)?גוש|סיעת\s+ביחד|מרדו|פוטש|בנט/u;

  function normalizeStoryToken(raw) {
    let t = String(raw || "")
      .toLowerCase()
      .replace(/[״"']/g, "");
    for (let i = 0; i < 2; i += 1) {
      if (t.length > 3 && /^[ובלמהכש]/u.test(t)) {
        const next = t.slice(1);
        if (next.length >= 3) t = next;
        else break;
      } else break;
    }
    if (t === "אייזנקוט") t = "איזנקוט";
    return t;
  }

  function storyMergeTokens(text) {
    return String(text || "")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/u)
      .map(normalizeStoryToken)
      .filter((t) => t.length > 2 && !STORY_MERGE_STOP.has(t));
  }

  function storyMergeNames(text) {
    const found = new Set();
    for (const m of String(text || "").matchAll(STORY_NAME_RE)) {
      let n = m[0]
        .toLowerCase()
        .replace(/[״"']/g, "")
        .replace(/[\s\-־]+/g, " ")
        .trim();
      if (n === "אייזנקוט") n = "איזנקוט";
      if (n === "בן גביר" || n === "בן-גביר" || n === "בן־גביר") n = "בן גביר";
      if (n.includes("לבן")) n = "בית הלבן";
      found.add(n);
    }
    return found;
  }

  function storyJaccard(a, b) {
    const A = new Set(a);
    const B = new Set(b);
    let inter = 0;
    for (const x of A) if (B.has(x)) inter += 1;
    const union = A.size + B.size - inter;
    return union ? inter / union : 0;
  }

  function formationArcId(text) {
    const t = String(text || "");
    if (!t.trim()) return null;
    if (STORY_SIDEBAR_RE.test(t)) return null;
    const head = t.slice(0, 180);
    if (STORY_THREAT_HEAD_RE.test(head)) return null;
    if (STORY_DIPLO_HEAD_RE.test(head) && !STORY_DOMESTIC_OVERRIDE_RE.test(head)) return null;
    if (!STORY_CHANGE_BLOC_RE.test(t)) return null;
    if (!STORY_FORMATION_RE.test(t)) return null;
    return "domestic-coalition-formation";
  }

  function sameArcStories(textA, textB) {
    const ta = String(textA || "");
    const tb = String(textB || "");
    const a = formationArcId(ta);
    const b = formationArcId(tb);
    if (a && b && a === b) return true;
    // Takeaway-length only — full story bodies need formationArcId on both sides.
    if (ta.length > 140 || tb.length > 140) return false;
    if (STORY_SIDEBAR_RE.test(ta) || STORY_SIDEBAR_RE.test(tb)) return false;
    if (!STORY_CHANGE_BLOC_RE.test(ta) || !STORY_CHANGE_BLOC_RE.test(tb)) return false;
    const namesA = storyMergeNames(ta);
    const namesB = storyMergeNames(tb);
    const shareKey = ["איזנקוט", "בנט"].some((k) => namesA.has(k) && namesB.has(k));
    if (!shareKey) return false;
    return Boolean(a || b || STORY_FORMATION_RE.test(ta) || STORY_FORMATION_RE.test(tb));
  }

  function sameEventStories(textA, textB) {
    const a = String(textA || "");
    const b = String(textB || "");
    const j = storyJaccard(storyMergeTokens(a), storyMergeTokens(b));
    const namesA = storyMergeNames(a);
    const namesB = storyMergeNames(b);
    const shared = [];
    for (const n of namesA) if (namesB.has(n)) shared.push(n);
    const bothCall = STORY_CALL_RE.test(a) && STORY_CALL_RE.test(b);
    if (shared.length >= 2 && (j >= 0.1 || bothCall)) return true;
    if (shared.length >= 1 && j >= 0.22) return true;
    if (j >= 0.28) return true;
    return false;
  }

  function sameStoryGroup(textA, textB) {
    return sameEventStories(textA, textB) || sameArcStories(textA, textB);
  }

  function storySubstanceScore(story) {
    const title = String(story?.title || "");
    const body = String(story?.body || "");
    const hay = `${title} ${body}`;
    let score = body.length;
    if (story?.publishedMs) score += 200;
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
    const progressed = [...list].sort((a, b) => storySubstanceScore(b) - storySubstanceScore(a))[0];
    const first = list[0];
    if ((first?.body || "").length >= 48) return first;
    return progressed || first;
  }

  function mergeNearDuplicateStories(stories) {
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
      const body = pickDistinctBlurb(title, [
        lead.body,
        lead.title,
        ...group.flatMap((s) => [s.body, s.title]),
      ]);
      const sources = [];
      const seenUrl = new Set();
      const flatSources = group.flatMap((s) => s.sources || []);
      const orderedSources = [
        ...flatSources.filter((src) => src?.url && !/news\.google\.com/i.test(src.url)),
        ...flatSources.filter((src) => src?.url && /news\.google\.com/i.test(src.url)),
      ];
      for (const src of orderedSources) {
        if (!src?.url || seenUrl.has(src.url)) continue;
        seenUrl.add(src.url);
        sources.push({
          label: cleanSourceLabel(src.label || "מקור", src.url),
          url: src.url,
        });
        if (sources.length >= 6) break;
      }
      const mergedStory = {
        title: title || stripOutletSuffix(primary.title) || primary.title,
        body,
        sources,
      };
      const figures =
        lead.figures?.length
          ? lead.figures
          : group.map((s) => s.figures).find((f) => f?.length);
      if (figures?.length) mergedStory.figures = figures;
      out.push(mergedStory);
    }
    return out;
  }

  function renderInterestTopics() {
    const count = selectedTopics.length;
    const hint = count
      ? `${count} נבחרו · התאמות מודגשות במקום`
      : "בחירה מרובה · לחיצה נוספת מבטלת";
    return `
      <details class="section topics" id="interest-topics">
        <summary class="topics-summary">
          <span class="topics-title">תחומי עניין</span>
          <span class="topics-hint">${escapeHtml(hint)}</span>
        </summary>
        <div class="topic-chips" role="group" aria-label="תחומי עניין">
          ${TOPICS.map((topic) => {
            const pressed = selectedTopics.includes(topic.id);
            return `<button type="button" class="topic-chip${pressed ? " selected" : ""}" data-topic="${escapeHtml(topic.id)}" aria-pressed="${pressed ? "true" : "false"}">${escapeHtml(topic.label)}</button>`;
          }).join("")}
        </div>
      </details>`;
  }

  function renderPartHeader(title, ymd, titleId) {
    const idAttr = titleId ? ` id="${escapeHtml(titleId)}"` : "";
    return `
      <header class="part-header">
        <h2 class="part-title"${idAttr}>${escapeHtml(title)}</h2>
        <p class="part-date">${escapeHtml(formatHe(ymd))}</p>
      </header>`;
  }

  function renderStories(stories) {
    // Merge same-event near-duplicates; keep first-seen order (no interest reordering).
    const merged = mergeNearDuplicateStories(stories);
    if (!merged?.length) return "";
    return `
      <section class="section">
        <h3>סיפורים מרכזיים</h3>
        ${merged
          .map((story, i) => {
            const title = stripOutletSuffix(story.title).slice(0, 140) || story.title;
            const body = pickDistinctBlurb(title, [story.body]);
            const text = storyText({ ...story, title, body });
            const matched = matchesSelection(text);
            const bodyHtml =
              body && !isTitleEcho(title, body) ? `<p>${escapeHtml(body)}</p>` : "";
            return `
          <details class="item${matched ? " topic-match" : ""}">
            <summary>
              <span class="rank">${i + 1}</span>
              <span class="sum">${escapeHtml(title)}${renderTopicTags(text)}</span>
            </summary>
            <div class="body">
              ${bodyHtml}
              ${renderFigures(enrichFiguresFromText(story))}
              ${renderSources(story.sources)}
            </div>
          </details>`;
          })
          .join("")}
      </section>`;
  }

  let generation = 0;
  let currentBriefing = null;
  let jsonpSeq = 0;

  function jerusalemClock() {
    return new Intl.DateTimeFormat("he-IL", {
      timeZone: "Asia/Jerusalem",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(new Date());
  }

  function odataJsonp(path, params) {
    const cb = `knessetJsonp_${Date.now()}_${jsonpSeq++}`;
    const url = new URL(`https://knesset.gov.il/Odata/ParliamentInfo.svc/${path}`);
    url.searchParams.set("$format", "json");
    url.searchParams.set("$callback", cb);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error("timeout"));
      }, 25000);
      function cleanup() {
        clearTimeout(timer);
        delete window[cb];
        script.remove();
      }
      window[cb] = (data) => {
        cleanup();
        resolve(data);
      };
      script.onerror = () => {
        cleanup();
        reject(new Error("network"));
      };
      script.src = url.toString();
      document.head.appendChild(script);
    });
  }

  async function odataAll(path, params, pageSize = 80) {
    const out = [];
    let skip = 0;
    for (;;) {
      const data = await odataJsonp(path, { ...params, $top: String(pageSize), $skip: String(skip) });
      const batch = data?.value || [];
      out.push(...batch);
      if (batch.length < pageSize) break;
      skip += pageSize;
      if (skip > 2000) break;
    }
    return out;
  }

  async function odataByIds(entity, field, ids) {
    const unique = [...new Set(ids.filter(Boolean))];
    const all = [];
    for (let i = 0; i < unique.length; i += 12) {
      const chunk = unique.slice(i, i + 12);
      const filter = chunk.map((id) => `${field} eq ${Number(id)}`).join(" or ");
      all.push(...(await odataAll(entity, { $filter: filter })));
    }
    return all;
  }

  function timeFromStart(startDate) {
    const match = String(startDate || "").match(/T(\d{2}:\d{2})/);
    return match ? match[1] : "";
  }

  function shortBillName(name) {
    let text = String(name || "").trim();
    text = text.replace(/^הצעת\s+חוק\s+/u, "");
    text = text.replace(/,?\s*התשפ["״][א-ת]-?\d{0,4}\s*$/u, "");
    text = text.replace(/\s+/g, " ").trim();
    const paren = text.indexOf("(");
    if (paren > 8 && paren < 60) return text.slice(0, paren).trim();
    if (text.length > 70) return `${text.slice(0, 67)}…`;
    return text;
  }

  function gistFromBillName(name) {
    const text = String(name || "").trim();
    const match = text.match(/\(([^)]{8,200})\)/u);
    if (match) {
      const clause = match[1].replace(/^תיקון\s*[-–—]?\s*/u, "").trim();
      if (/ביטול\s+החוק/u.test(clause)) return `ביטול החוק — ${shortBillName(text)}`;
      return clause;
    }
    return `מהות ההצעה: ${shortBillName(text)}`;
  }

  function allowlistedUrl(url) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
      const host = parsed.hostname.toLowerCase();
      return host === "fs.knesset.gov.il" || host === "knesset.gov.il" || host.endsWith(".knesset.gov.il");
    } catch {
      return false;
    }
  }

  function httpsUrl(url) {
    return String(url || "").replace(/^http:/, "https:");
  }

  function sessionIdFromUrl(url) {
    const match = String(url || "").match(/ItemID=(\d+)/);
    return match ? match[1] : "";
  }

  function isBackgroundDoc(doc) {
    const group = String(doc.GroupTypeDesc || "");
    return /רקע|מסמך|חומר/u.test(group) && !/פרוטוקול|סיכום ישיבה|הודעה לעיתונות/u.test(group);
  }

  function isOutcomeDoc(doc) {
    const group = String(doc.GroupTypeDesc || "");
    return /הודעה לעיתונות|סיכום ישיבה|פרוטוקול ועדה/u.test(group);
  }

  function isTorDoc(doc) {
    const group = String(doc.GroupTypeDesc || "");
    const path = String(doc.FilePath || "");
    return /תור מליאה/u.test(group) || /_tor_/i.test(path);
  }

  function balanceParens(text) {
    const open = (text.match(/\(/g) || []).length;
    const close = (text.match(/\)/g) || []).length;
    return open > close ? `${text}${")".repeat(open - close)}` : text;
  }

  function cleanItemName(name) {
    const stripped = String(name || "")
      .replace(/\s+/g, " ")
      .replace(/,?\s*התשפ["״'][א-ת]\s*-?\s*\d{0,4}\s*$/u, "")
      .replace(/[,\s]+$/u, "")
      .trim();
    return balanceParens(stripped);
  }

  function normAgenda(text) {
    return String(text || "")
      .replace(/[״"׳']/g, "")
      .replace(/\s+/g, " ")
      .replace(/תיקון\s*-\s*/g, "תיקון ")
      .trim();
  }

  function coveredByTitle(title, name) {
    const titled = normAgenda(title);
    const item = normAgenda(name);
    if (!item) return true;
    if (/ביטול החוק/.test(item) && !/ביטול/.test(titled)) return false;
    const core = item.split("(")[0].replace(/^הצעת\s+/u, "").trim();
    if (core.length >= 10 && titled.includes(core)) return true;
    return titled.includes(item.slice(0, Math.min(36, item.length)));
  }

  function agendaText(title, items, note) {
    const names = [];
    for (const item of items || []) {
      const name = cleanItemName(item?.Name || item?.name || "");
      if (!name || names.includes(name)) continue;
      names.push(name);
    }
    const parts = String(note || "")
      .replace(/\s+/g, " ")
      .split(/(?<=\.)\s+/u)
      .map((part) => part.replace(/^[-–—:\s]+/u, "").replace(/\.+$/u, "").trim())
      .filter(Boolean);
    const logistics = [];
    const substance = [];
    for (const part of parts) {
      if (/תמשך|תימשך|עד שעה|משותפת עם/u.test(part)) logistics.push(part);
      else substance.push(part);
    }
    const missing = names.filter((name) => !coveredByTitle(title, name));
    const stage = substance.find((part) => /קריאה/u.test(part)) || "";
    const rest = substance.filter((part) => part !== stage);
    const lines = [];
    const asSentence = (text) => {
      const clean = String(text || "").replace(/\s+/g, " ").trim().replace(/\.+$/u, "");
      return clean ? `${clean}.` : "";
    };
    if (missing.length) {
      const last = missing[missing.length - 1];
      const subject = missing.length === 1 ? last : `${missing.slice(0, -1).join(", ")} ו${last}`;
      lines.push(asSentence(stage ? `${stage} של ${subject}` : subject));
    } else if (stage && !/קריאה/u.test(title || "")) {
      lines.push(asSentence(stage));
    }
    for (const part of rest) {
      if (lines.length >= 2) break;
      lines.push(asSentence(part));
    }
    const summary = lines.join(" ").replace(/\s+/g, " ").trim();
    const noteText = logistics.join(". ");
    let agendaNote;
    if (noteText) {
      agendaNote = noteText.length <= 140 ? noteText : noteText.slice(0, noteText.lastIndexOf(" ", 140) > 40 ? noteText.lastIndexOf(" ", 140) : 140);
    }
    return { summary: summary || null, agendaNote };
  }

  function isDocumentSummary(text) {
    const prev = String(text || "");
    if (!prev || prev.startsWith("אין חומרי רקע") || prev.startsWith("תקציר:") || prev.startsWith("חומרי רקע מצורפים")) return false;
    if (looksLikeGibberish(prev)) return false;
    if (/@/.test(prev)) return false;
    if ((prev.match(/\d{4,}-\d{2}-\d{2}/g) || []).length >= 2) return false;
    if (/^(הכנה לקריאה|הצעת |יתרות |החלטת |תמונת |סטאטוס |דיון )/u.test(prev)) return false;
    return prev.length > 140;
  }

  async function fetchKnessetLive(ymd, previousCommittees) {
    const dayFilter = `StartDate ge datetime'${ymd}T00:00:00' and StartDate lt datetime'${ymd}T23:59:59'`;
    const [committeeSessions, plenumSessions] = await Promise.all([
      odataAll("KNS_CommitteeSession", { $filter: dayFilter, $orderby: "StartDate asc" }),
      odataAll("KNS_PlenumSession", { $filter: dayFilter, $orderby: "StartDate asc" }),
    ]);
    const publicSessions = committeeSessions.filter((session) => session.TypeDesc === "פתוחה");
    const prevById = new Map();
    for (const committee of previousCommittees || []) {
      const id = sessionIdFromUrl(committee.agendaUrl);
      if (id) prevById.set(id, committee);
    }

    const sessionIds = publicSessions.map((session) => session.CommitteeSessionID);
    const [committeeRows, docRows, itemRows] = await Promise.all([
      odataByIds("KNS_Committee", "CommitteeID", publicSessions.map((session) => session.CommitteeID)),
      odataByIds("KNS_DocumentCommitteeSession", "CommitteeSessionID", sessionIds),
      odataByIds("KNS_CmtSessionItem", "CommitteeSessionID", sessionIds),
    ]);
    const committeesById = new Map(committeeRows.map((row) => [row.CommitteeID, row]));
    const itemsBySession = new Map();
    for (const item of itemRows) {
      const list = itemsBySession.get(item.CommitteeSessionID) || [];
      list.push(item);
      itemsBySession.set(item.CommitteeSessionID, list);
    }
    const docsBySession = new Map();
    const docsNewestFirst = [...docRows].sort((a, b) =>
      String(b.LastUpdatedDate || "").localeCompare(String(a.LastUpdatedDate || ""))
    );
    for (const doc of docsNewestFirst) {
      const list = docsBySession.get(doc.CommitteeSessionID) || [];
      list.push(doc);
      docsBySession.set(doc.CommitteeSessionID, list);
    }

    const committees = publicSessions.map((session) => {
      const meta = committeesById.get(session.CommitteeID);
      const sessionDocs = docsBySession.get(session.CommitteeSessionID) || [];
      const background = sessionDocs
        .filter(isBackgroundDoc)
        .filter((doc) => allowlistedUrl(doc.FilePath))
        .filter(
          (doc) =>
            /PDF|DOCX|WORD|OOXML/i.test(String(doc.ApplicationDesc || "")) ||
            /\.pdf($|\?)/i.test(doc.FilePath)
        )
        .slice(0, 6)
        .map((doc) => ({
          label: String(doc.GroupTypeDesc || "מסמך רקע").replace(/\s*-\s*.*$/u, "").trim() || "מסמך רקע",
          url: httpsUrl(doc.FilePath),
        }));
      const hasOutcomeDocs = sessionDocs.some(isOutcomeDoc);
      const cancelled = session.StatusID === 193 || session.StatusDesc === "מבוטלת";
      const finishMs = parseKnessetLocalMs(session.FinishDate);
      const finishedByClock = Number.isFinite(finishMs) && finishMs <= Date.now();
      const sessionEnded = Boolean(cancelled || finishedByClock || hasOutcomeDocs);
      const previous = prevById.get(String(session.CommitteeSessionID));
      const title = meta?.Name || `ועדה ${session.CommitteeID}`;
      const agendaUrl = httpsUrl(session.SessionUrl) ||
        `https://main.knesset.gov.il/Activity/committees/Pages/AllCommitteesAgenda.aspx?Tab=3&ItemID=${session.CommitteeSessionID}`;
      const agenda = agendaText(title, itemsBySession.get(session.CommitteeSessionID), session.Note);
      const keptOutcome =
        previous?.outcomeSummary && looksLikeOutcomeText(previous.outcomeSummary)
          ? previous.outcomeSummary
          : looksLikeOutcomeText(previous?.summary)
            ? previous.summary
            : null;
      const kept = isDocumentSummary(previous?.summary) ? previous.summary : null;
      let summary = kept || agenda.summary || "אין חומרי רקע";
      if (kept && agenda.summary && /ביטול החוק/u.test(agenda.summary) && !/ביטול/u.test(kept) && !/ביטול/u.test(title)) {
        summary = `${agenda.summary} ${kept}`.replace(/\s+/g, " ").trim();
      }
      // Keep morning-prepared non-Knesset note across live schedule refresh.
      const externalNote = previous?.externalNote?.text ? previous.externalNote : undefined;
      const draft = {
        time: timeFromStart(session.StartDate),
        title,
        summary,
        agendaUrl,
        ...(agenda.agendaNote ? { agendaNote: agenda.agendaNote } : {}),
        background,
        ...(externalNote ? { externalNote } : {}),
        ...(previous?.plainHe ? { plainHe: previous.plainHe } : {}),
        ...(sessionEnded ? { sessionEnded: true } : {}),
        ...(cancelled ? { cancelled: true } : {}),
        ...(keptOutcome ? { outcomeSummary: keptOutcome } : {}),
      };
      if (sessionEnded) {
        if (keptOutcome) {
          draft.summary = keptOutcome;
        } else if (!looksLikeOutcomeText(draft.summary)) {
          draft.summary = agendaSubjectFramingClient(draft);
          draft.plainHe = draft.summary;
        }
      } else {
        const plainHe = draft.plainHe || plainHeFromCommitteeClient(draft);
        if (plainHe) draft.plainHe = plainHe;
        draft.summary = coherentCommitteeSummary(draft);
      }
      return draft;
    });

    let plenary = null;
    const plenum = plenumSessions[0] || null;
    if (plenum) {
      let items = [];
      let docs = [];
      try {
        items = await odataAll("KNS_PlmSessionItem", {
          $filter: `PlenumSessionID eq ${plenum.PlenumSessionID}`,
          $orderby: "Ordinal asc",
        });
      } catch {
        items = [];
      }
      try {
        docs = await odataAll("KNS_DocumentPlenumSession", {
          $filter: `PlenumSessionID eq ${plenum.PlenumSessionID}`,
          $orderby: "LastUpdatedDate desc",
        });
      } catch {
        docs = [];
      }
      const seen = new Set();
      const bills = [];
      for (const item of items) {
        if (item.ItemTypeDesc && !/הצעת חוק|הצעה/u.test(item.ItemTypeDesc) && item.ItemTypeID !== 2) continue;
        const key = item.ItemID || item.Name;
        if (seen.has(key)) continue;
        seen.add(key);
        const name = shortBillName(item.Name);
        const gist = gistFromBillName(item.Name);
        const bill = { name, gist };
        const plainHe = plainHeFromBillClient(bill);
        if (plainHe) bill.plainHe = plainHe;
        bills.push(bill);
      }
      const tor = docs.find(isTorDoc);
      plenary = {
        time: timeFromStart(plenum.StartDate),
        title: "מליאה",
        priorityBills: bills.slice(0, 12),
        otherBills: bills.slice(12).map((bill) => {
          const plain = bill.plainHe ? ` · ${bill.plainHe}` : "";
          return `${bill.name} — ${bill.gist}${plain}`;
        }),
        torNote: "מסמך תור מליאה (סדר דיון מתוכנן בכנסת — לא פרוטוקול או סיכום ישיבה)",
        torUrl: tor?.FilePath ? httpsUrl(tor.FilePath) : null,
      };
    }

    return { plenary, committees };
  }

  function setRefreshStatus(text, isError) {
    const status = document.getElementById("refresh-status");
    if (!status) return;
    status.textContent = text || "";
    status.classList.toggle("error", Boolean(isError));
  }

  function bindItemToggles(root) {
    root.querySelectorAll("details.item").forEach((el) => {
      if (el.dataset.bound === "1") return;
      el.dataset.bound = "1";
      el.addEventListener("toggle", () => {
        if (!el.open) return;
        const summary = el.querySelector(":scope > summary");
        if (!summary) return;
        const top = summary.getBoundingClientRect().top;
        if (top < 12 || top > window.innerHeight * 0.55) {
          summary.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
      });
    });
  }

  async function refreshKnesset() {
    if (!currentBriefing) return;
    const gen = generation;
    const ymd = currentBriefing.date;
    const button = document.getElementById("refresh-knesset");
    if (button) {
      button.disabled = true;
      button.textContent = "מרענן…";
      button.setAttribute("aria-busy", "true");
    }
    setRefreshStatus("מושך את סדר היום מהכנסת…", false);
    try {
      const live = await fetchKnessetLive(ymd, currentBriefing.committees);
      if (gen !== generation) return;
      currentBriefing = { ...currentBriefing, plenary: live.plenary, committees: live.committees };
      const body = document.getElementById("knesset-body");
      if (body) {
        body.innerHTML = `${renderPlenary(live.plenary)}${renderCommittees(live.committees)}${knessetEmpty(live)}`;
        bindItemToggles(body);
      }
      setRefreshStatus(`עודכן ב־${jerusalemClock()}`, false);
    } catch (err) {
      if (gen !== generation) return;
      setRefreshStatus("לא הצלחנו למשוך סדר יום מעודכן.", true);
      console.error(err);
    } finally {
      if (gen !== generation) return;
      const currentButton = document.getElementById("refresh-knesset");
      if (currentButton) {
        currentButton.disabled = false;
        currentButton.textContent = "רענון סדר היום";
        currentButton.removeAttribute("aria-busy");
      }
    }
  }

  function renderPlenary(plenary) {
    if (!plenary) return "";
    const priorityBills = plenary.priorityBills || [];
    const otherBills = plenary.otherBills || [];
    const plenaryMatched =
      selectedTopics.length > 0 &&
      [...priorityBills, ...otherBills].some((bill) => matchesSelection(billText(bill)));
    const priority = priorityBills
      .map((b) => {
        const text = billText(b);
        const matched = matchesSelection(text);
        const plain = plainHeFromBillClient(b);
        const process = b.gist
          ? `<details class="nested process"><summary>פרטים</summary><p class="process-line">${escapeHtml(b.gist)}</p></details>`
          : "";
        return `<li class="${matched ? "topic-match" : ""}"><strong>${escapeHtml(b.name)}</strong>${renderTopicTags(text)}${renderPlainLine(plain)}${process}</li>`;
      })
      .join("");
    const other = otherBills
      .map((line) => {
        const text = billText(line);
        const matched = matchesSelection(text);
        if (typeof line === "string") {
          const parts = line.split(/\s+·\s+/u);
          const main = parts[0] || line;
          const plain = parts[1] || plainHeFromBillClient(line);
          return `<li class="${matched ? "topic-match" : ""}">${escapeHtml(main)}${renderTopicTags(text)}${renderPlainLine(plain)}</li>`;
        }
        const plain = plainHeFromBillClient(line);
        return `<li class="${matched ? "topic-match" : ""}"><strong>${escapeHtml(line.name)}</strong>${renderTopicTags(text)}${renderPlainLine(plain)}</li>`;
      })
      .join("");
    return `
      <details class="item knesset${plenaryMatched ? " topic-match" : ""}" open>
        <summary>
          <span class="when">${escapeHtml(plenary.time)}</span>
          <span class="sum">${escapeHtml(plenary.title || "מליאה")}</span>
        </summary>
        <div class="body">
          <p class="knesset-lead">מה יעלה להצבעה ומה זה ישנה לאנשים — לא רק שמות הצעות.</p>
          <ul class="bills">${priority}</ul>
          ${
            other
              ? `<details class="nested">
                  <summary>שאר הצעות החוק</summary>
                  <ul class="bills compact">${other}</ul>
                </details>`
              : ""
          }
          ${
            plenary.torUrl
              ? `<details class="nested process"><summary>פרטים</summary><p class="doc-note">${escapeHtml(plenary.torNote || "תור מליאה")}: ${link("תור מליאה", plenary.torUrl)}</p></details>`
              : ""
          }
        </div>
      </details>`;
  }

  function renderExternalNote(note) {
    if (!note?.text || !note?.sources?.length) return "";
    // Toggle stays «רקע חיצוני»; revealed box = body + sources only (no «לא מכנסת» line).
    return `
      <div class="external-wrap">
        <button type="button" class="external-toggle" aria-expanded="false">רקע חיצוני</button>
        <div class="external-panel" hidden>
          <p class="external-text">${escapeHtml(note.text)}</p>
          ${renderSources(note.sources)}
        </div>
      </div>`;
  }

  function renderCommittees(committees) {
    return (committees || [])
      .map((c) => {
        const blurb = coherentCommitteeSummary(c);
        const text = `${committeeText(c)} ${blurb}`;
        const matched = matchesSelection(text);
        const bg = renderBackgroundLinks(c.background);
        const note = c.agendaNote ? ` · ${escapeHtml(c.agendaNote)}` : "";
        const emptyClass =
          /^אין חומרי רקע/u.test(blurb) || /^עדיין אין מסמכים/u.test(blurb) ? "empty-bg" : "";
        // When the sitting ended without outcome text, avoid future-tense cards.
        let displayBlurb = blurb || "";
        if ((c.sessionEnded || c.cancelled) && !looksLikeOutcomeText(displayBlurb)) {
          displayBlurb = agendaSubjectFramingClient(c);
        } else if (c.outcomeSummary && looksLikeOutcomeText(c.outcomeSummary)) {
          displayBlurb = c.outcomeSummary;
        }
        return `
        <details class="item knesset${matched ? " topic-match" : ""}">
          <summary>
            <span class="when">${escapeHtml(c.time)}</span>
            <span class="sum">${escapeHtml(c.title)}${renderTopicTags(text)}</span>
          </summary>
          <div class="body">
            <p class="committee-summary ${emptyClass}">${escapeHtml(displayBlurb || "")}</p>
            <p class="doc-note">${link("סדר יום", c.agendaUrl)}${note}${bg}</p>
            ${renderExternalNote(c.externalNote)}
          </div>
        </details>`;
      })
      .join("");
  }

  function knessetEmpty(data) {
    if (data.plenary || data.committees?.length) return "";
    return `<p class="empty-bg">לא נמצאו ישיבות פתוחות להיום.</p>`;
  }

  function renderBriefing(data) {
    const knessetDate = data.date || jerusalemNow();
    const newsDate = newsDateFor(data);
    const map = ensureDayMap(data);
    return `
      ${renderInterestTopics()}
      ${renderTakeaways(data)}
      <section class="day-part" aria-labelledby="part-news-title">
        ${renderPartHeader("אתמול", newsDate, "part-news-title")}
        ${renderStories(data.stories)}
      </section>
      <section class="day-part" aria-labelledby="part-knesset-title">
        ${renderPartHeader("היום", knessetDate, "part-knesset-title")}
        <p class="part-lead-sub">${escapeHtml([map.plenary, map.committees].filter(Boolean).join(" "))}</p>
        <div class="refresh-row">
          <button type="button" id="refresh-knesset" class="refresh">רענון סדר היום</button>
          <p id="refresh-status" class="refresh-status" aria-live="polite"></p>
        </div>
        <section class="section" id="knesset">
          <h3>הכנסת היום</h3>
          <div id="knesset-body">
            ${renderPlenary(data.plenary)}
            ${renderCommittees(data.committees)}
            ${knessetEmpty(data)}
          </div>
        </section>
      </section>`;
  }

  function rerenderFromCurrent(keepTopicsOpen) {
    if (!currentBriefing) return;
    const topicsOpen = keepTopicsOpen || document.getElementById("interest-topics")?.open;
    const refreshStatus = document.getElementById("refresh-status");
    const statusText = refreshStatus?.textContent || "";
    const statusError = refreshStatus?.classList.contains("error") || false;
    app.innerHTML = renderBriefing(currentBriefing);
    const topics = document.getElementById("interest-topics");
    if (topics && topicsOpen) topics.open = true;
    if (statusText) setRefreshStatus(statusText, statusError);
    bindItemToggles(app);
  }

  async function loadDate(ymd) {
    const token = ++loadToken;
    generation += 1;
    currentBriefing = null;
    app.innerHTML = `<p class="loading">טוען…</p>`;
    fillDateSelect(ymd);
    try {
      const res = await fetch(`./data/${ymd}.json`, { cache: "no-store" });
      if (token !== loadToken) return;
      if (res.status === 404) {
        app.innerHTML = `<p class="empty">אין תדריך לתאריך זה עדיין.</p>`;
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (token !== loadToken) return;
      currentBriefing = data;
      app.innerHTML = renderBriefing(data);
      bindItemToggles(app);
    } catch (err) {
      if (token !== loadToken) return;
      app.innerHTML = `<p class="error">לא ניתן לטעון את התדריך.</p>`;
      console.error(err);
    }
  }

  select.addEventListener("change", () => {
    loadDate(select.value);
  });

  app.addEventListener("click", (event) => {
    const topicChip = event.target.closest(".topic-chip");
    if (topicChip) {
      const topicId = topicChip.getAttribute("data-topic");
      if (!topicById(topicId)) return;
      const next = selectedTopics.includes(topicId)
        ? selectedTopics.filter((id) => id !== topicId)
        : selectedTopics.concat(topicId);
      saveSelectedTopics(next);
      rerenderFromCurrent(true);
      return;
    }
    const externalToggle = event.target.closest(".external-toggle");
    if (externalToggle) {
      const panel = externalToggle.parentElement?.querySelector(".external-panel");
      if (!panel) return;
      const open = panel.hasAttribute("hidden");
      if (open) panel.removeAttribute("hidden");
      else panel.setAttribute("hidden", "");
      externalToggle.setAttribute("aria-expanded", open ? "true" : "false");
      return;
    }
    const button = event.target.closest("#refresh-knesset");
    if (!button || button.disabled) return;
    refreshKnesset();
  });

  const today = jerusalemNow();
  fillDateSelect(today);
  loadDate(today);
})();
