/** Clean outlet labels and prefer original article URLs when known. */

const RELAY_RE = /\s*דרך\s+Google\s+News\s*/giu;
const BLOCKED_HOST_RE =
  /(?:^|\.)(?:i24news\.tv|i24news\.com|mako\.co\.il|n12\.co\.il|13tv\.co\.il|reshet\.tv|channel13\.co\.il)$/i;

const HOST_OUTLET = [
  { re: /ynet\.co\.il$/i, label: "ynet" },
  { re: /walla\.co\.il$/i, label: "walla" },
  { re: /maariv\.co\.il$/i, label: "מעריב" },
  { re: /haaretz\./i, label: "הארץ" },
  { re: /globes\.co\.il$/i, label: "גלובס" },
  { re: /jpost\.com$/i, label: "JPost" },
  { re: /timesofisrael\.com$/i, label: "ToI" },
  { re: /kan\.org\.il$/i, label: "כאן" },
];

const LABEL_ALIASES = [
  { re: /^כאן(?:\s*11)?$/u, label: "כאן" },
  { re: /^haaretz$/iu, label: "הארץ" },
  { re: /^times\s*of\s*israel$/iu, label: "ToI" },
  { re: /^toi$/iu, label: "ToI" },
  { re: /^jerusalem\s*post$/iu, label: "JPost" },
];

export function isBlockedSourceHost(url) {
  try {
    return BLOCKED_HOST_RE.test(new URL(url).hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function isGoogleNewsUrl(url) {
  try {
    return new URL(url).hostname.toLowerCase().includes("news.google.com");
  } catch {
    return false;
  }
}

export function outletLabelFromHost(url) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    for (const entry of HOST_OUTLET) {
      if (entry.re.test(host)) return entry.label;
    }
  } catch {
    /* ignore */
  }
  return "";
}

/** Strip relay noise like "דרך Google News"; normalize known outlet names. */
export function cleanSourceLabel(label, url) {
  let out = String(label || "")
    .replace(RELAY_RE, " ")
    .replace(/\s+/g, " ")
    .trim();
  out = out.replace(/\s*[—–-]\s*.*$/u, "").trim(); // drop "ynet — headline tip"
  for (const entry of LABEL_ALIASES) {
    if (entry.re.test(out)) {
      out = entry.label;
      break;
    }
  }
  const fromUrl = outletLabelFromHost(url);
  if (fromUrl) return fromUrl;
  if (out && !/google\s*news/iu.test(out)) return out;
  return fromUrl || out || "מקור";
}

/**
 * Build a display source row entry.
 * Prefer a direct publisher URL when known; always show a clean outlet name.
 */
export function normalizeSource({ label, url, originalUrl }) {
  const direct = originalUrl && !isGoogleNewsUrl(originalUrl) ? originalUrl : "";
  const href = direct || url || "";
  if (!href || isBlockedSourceHost(href)) return null;
  return {
    label: cleanSourceLabel(label, direct || href),
    url: href,
  };
}
