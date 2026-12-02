/** Minimal RSS/Atom item extractor (no npm deps). */

import { cleanSourceLabel, isGoogleNewsUrl } from "./sources.mjs";

const NAMED_ENTITIES = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  hellip: "…",
  mdash: "—",
  ndash: "–",
  lsquo: "’",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  laquo: "«",
  raquo: "»",
};

function entityChar(code) {
  if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return "";
  if (code === 0xa0) return " ";
  if (code < 32 && code !== 9 && code !== 10 && code !== 13) return "";
  try {
    return String.fromCodePoint(code);
  } catch {
    return "";
  }
}

function decodeEntities(s) {
  let text = String(s || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  for (let pass = 0; pass < 3; pass += 1) {
    const next = text
      .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => entityChar(Number.parseInt(hex, 16)))
      .replace(/&#(\d+);/g, (_, num) => entityChar(Number.parseInt(num, 10)))
      .replace(/&([a-zA-Z]+);/g, (match, name) => {
        const value = NAMED_ENTITIES[name.toLowerCase()];
        return value === undefined ? match : value;
      });
    if (next === text) break;
    text = next;
  }
  return text
    .replace(/<[^>]+>/g, " ")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tag(block, name) {
  const re = new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i");
  const m = block.match(re);
  return m ? decodeEntities(m[1]) : "";
}

function attr(block, name, attrName) {
  const re = new RegExp(`<${name}[^>]*\\s${attrName}=["']([^"']+)["'][^>]*/?>`, "i");
  const m = block.match(re);
  return m ? m[1] : "";
}

/** Google News RSS often includes <source url="https://www.haaretz.co.il">הארץ</source>. */
function sourceMeta(block) {
  const m = block.match(/<source\b([^>]*)>([\s\S]*?)<\/source>/i);
  if (!m) return { label: "", homepage: "" };
  const attrs = m[1] || "";
  const homepage = (attrs.match(/\burl=["']([^"']+)["']/i) || [])[1] || "";
  const label = decodeEntities(m[2] || "");
  return { label, homepage };
}

/** Best-effort original article URL from description HTML (when present). */
function originalFromDescription(description, feedHomepage) {
  const hrefs = [...String(description || "").matchAll(/\bhref=["']([^"']+)["']/gi)].map((m) => m[1]);
  for (const href of hrefs) {
    if (!href || isGoogleNewsUrl(href)) continue;
    try {
      const host = new URL(href).hostname.toLowerCase();
      if (feedHomepage) {
        const want = new URL(feedHomepage).hostname.toLowerCase().replace(/^www\./, "");
        if (host.replace(/^www\./, "").endsWith(want.replace(/^www\./, ""))) return href;
      }
      // Accept any non-GN http(s) article-looking link.
      if (/^https?:/i.test(href)) return href;
    } catch {
      /* ignore */
    }
  }
  return "";
}

function parseItems(xml) {
  const items = [];
  const chunks = xml.split(/<item[\s>]/i).slice(1);
  for (const chunk of chunks) {
    const block = chunk.split(/<\/item>/i)[0] || "";
    const title = tag(block, "title");
    const link =
      tag(block, "link") ||
      attr(block, "link", "href") ||
      tag(block, "guid");
    const description = tag(block, "description") || tag(block, "content:encoded");
    const pubDate = tag(block, "pubDate") || tag(block, "dc:date") || tag(block, "published");
    const source = sourceMeta(block);
    if (!title || !link) continue;
    const originalUrl = originalFromDescription(description, source.homepage);
    items.push({
      title,
      url: link,
      description,
      publishedAt: pubDate || null,
      sourceLabelHint: source.label || "",
      originalUrl: originalUrl || "",
    });
  }
  // Atom fallback
  if (!items.length) {
    const entries = xml.split(/<entry[\s>]/i).slice(1);
    for (const chunk of entries) {
      const block = chunk.split(/<\/entry>/i)[0] || "";
      const title = tag(block, "title");
      const link = attr(block, "link", "href") || tag(block, "id");
      const description = tag(block, "summary") || tag(block, "content");
      const pubDate = tag(block, "updated") || tag(block, "published");
      if (!title || !link) continue;
      items.push({ title, url: link, description, publishedAt: pubDate || null, sourceLabelHint: "", originalUrl: "" });
    }
  }
  return items;
}

export const FEEDS = [
  { id: "ynet", label: "ynet", url: "https://www.ynet.co.il/Integration/StoryRss2.xml" },
  { id: "walla", label: "walla", url: "https://rss.walla.co.il/feed/1?type=main" },
  { id: "maariv", label: "מעריב", url: "https://www.maariv.co.il/Rss/RssFeedsPolitics" },
  { id: "jpost", label: "JPost", url: "https://www.jpost.com/rss/rssfeedsfrontpage.aspx" },
  {
    id: "haaretz-gn",
    label: "הארץ",
    url: "https://news.google.com/rss/search?q=site:haaretz.co.il+when:1d&hl=he&gl=IL&ceid=IL:he",
  },
  {
    id: "toi-gn",
    label: "ToI",
    url: "https://news.google.com/rss/search?q=site:timesofisrael.com+when:1d&hl=en&gl=IL&ceid=IL:en",
  },
  {
    id: "globes-gn",
    label: "גלובס",
    url: "https://news.google.com/rss/search?q=site:globes.co.il+when:1d&hl=he&gl=IL&ceid=IL:he",
  },
  {
    id: "kan-gn",
    label: "כאן",
    url: "https://news.google.com/rss/search?q=site:kan.org.il+when:1d&hl=he&gl=IL&ceid=IL:he",
  },
];

async function fetchText(url) {
  const res = await fetch(url, {
    headers: {
      "User-Agent": "israeli-politics-briefing-bot/1.0 (+github pages daily refresh)",
      Accept: "application/rss+xml, application/xml, text/xml, */*",
    },
    redirect: "follow",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

export async function fetchNewsWindow({ hours = 24, now = new Date() } = {}) {
  const cutoff = now.getTime() - hours * 3600_000;
  const results = [];
  const errors = [];

  await Promise.all(
    FEEDS.map(async (feed) => {
      try {
        const xml = await fetchText(feed.url);
        const items = parseItems(xml);
        for (const item of items) {
          let ts = null;
          if (item.publishedAt) {
            const t = Date.parse(item.publishedAt);
            if (!Number.isNaN(t)) ts = t;
          }
          // Google News / some feeds omit usable dates — keep them if query is when:1d
          if (ts != null && ts < cutoff && !feed.id.endsWith("-gn")) continue;
          const label = cleanSourceLabel(item.sourceLabelHint || feed.label, item.originalUrl || item.url);
          const url = item.originalUrl && !isGoogleNewsUrl(item.originalUrl) ? item.originalUrl : item.url;
          results.push({
            sourceId: feed.id,
            sourceLabel: label,
            title: item.title,
            url,
            // Keep GN redirect target when we already swapped to a direct URL.
            ...(item.originalUrl && url === item.originalUrl && isGoogleNewsUrl(item.url)
              ? { googleNewsUrl: item.url }
              : {}),
            description: item.description?.slice(0, 600) || "",
            publishedAt: item.publishedAt,
            publishedMs: ts,
          });
        }
      } catch (err) {
        errors.push({ feed: feed.id, error: String(err?.message || err) });
      }
    })
  );

  // Deduplicate by URL
  const byUrl = new Map();
  for (const item of results) {
    if (!byUrl.has(item.url)) byUrl.set(item.url, item);
  }

  return {
    fetchedAt: now.toISOString(),
    hours,
    items: [...byUrl.values()],
    errors,
  };
}

export { decodeEntities };
