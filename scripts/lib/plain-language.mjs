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

/** Non-famous figures → short Hebrew role (first mention). */
const ROLE_BY_NAME = [
  { re: /גיורא\s+לוי/u, name: "גיורא לוי", role: "מפקדו לשעבר של נפתלי בנט" },
  { re: /משה\s+הלל\s+הירש/u, name: "הרב משה הלל הירש", role: "המנהיג הרוחני של דגל התורה" },
  { re: /שגריר\s+ארה["״']?ב\s+באו["״']?ם/u, name: "שגריר ארה״ב באו״ם", role: "נציג ארצות הברית באומות המאוחדות" },
  { re: /חנמאל\s+דורפמן/u, name: "ח״כ חנמאל דורפמן", role: "חבר כנסת" },
  { re: /קדרי\s+סמארה/u, name: "קדרי סמארה", role: "נאשם בתיק רצח שסוקר בתקשורת" },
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

function stripOutletSuffix(text) {
  return String(text || "")
    .replace(/\s*-\s*(ynet|וואלה|מעריב|JPost|Haaretz|כאן\s*11?).*$/i, "")
    .trim();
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

/**
 * Soft empty copy when uploads are missing but agenda subject exists.
 * Hard empty only when there is truly no subject.
 */
export function softEmptySummary({ title, summary, agendaSubject }) {
  const prev = String(summary || "").trim();
  const subject = String(agendaSubject || subjectFromCommitteeTitle(title) || "").trim();
  if (prev && !/^אין חומרי רקע/u.test(prev)) return prev;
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
  if (/תוכנית\s*550|תקאדום|שוויון\s+חברתי/u.test(hay)) {
    return "עוקבים אחרי תקציבי תוכנית החומש לחברה הערבית — לאן הולך הכסף.";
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
 * Up to 3 short plain-Hebrew takeaways from changed[]/news (source order).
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
    if (out.length >= 3) return out;
  }
  for (const story of stories || []) {
    push(story?.title || story?.body);
    if (out.length >= 3) return out;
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

function whyTodayFromStory(text, name) {
  const t = String(text || "");
  if (!t || !name) return "";
  // Only when the surrounding copy already states today's stake — no speculation.
  if (/מגעים\s+להקמת\s+ממשלה|הקמת\s+ממשלה/u.test(t) && /איזנקוט|בנט|טראמפ/u.test(name + t)) {
    if (/שוחח|שיח|דנ[ויו]/u.test(t)) {
      return "שיחה שנוגעת למגעים הפוליטיים ולסוגיות ביטחון שעל הפרק כעת.";
    }
  }
  if (
    (/מפקד(?:ו|ה)\s+לשעבר/u.test(t) || /גיורא\s+לוי/u.test(name)) &&
    /בנט/u.test(t) &&
    /איזנקוט/u.test(t)
  ) {
    return "מדברים על התיאום בין בנט לאיזנקוט במגעים הפוליטיים.";
  }
  if (/שגריר/u.test(name) && /עזה|התחייבות/u.test(t)) {
    return "לחץ אמריקאי פומבי שקשור להתחייבויות ישראל בעזה.";
  }
  return "";
}

/**
 * Enrich a story with first-mention role + optional why-today (when context is enough).
 */
export function enrichStoryWho({ title, body, sources }) {
  const text = `${title || ""} ${body || ""}`;
  const figures = [];
  const seen = new Set();
  for (const entry of ROLE_BY_NAME) {
    if (!entry.re.test(text)) continue;
    if (WELL_KNOWN.has(entry.name)) continue;
    if (seen.has(entry.name)) continue;
    seen.add(entry.name);
    const whyToday = whyTodayFromStory(text, entry.name);
    figures.push({
      name: entry.name,
      role: entry.role,
      ...(whyToday ? { whyToday } : {}),
    });
  }
  const out = { title, body, sources };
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

export function enrichCommittee(committee) {
  const summary = softEmptySummary(committee);
  const plainHe = committee.plainHe || plainHeFromCommittee({ ...committee, summary });
  return {
    ...committee,
    summary,
    ...(plainHe ? { plainHe } : {}),
  };
}

export { subjectFromCommitteeTitle };
