/**
 * References-list link text (Semrush: links whose anchor text is a bare URL).
 *
 * Clarion writes some reference lists as
 *   <li id="ref2"><p>NIDA. Supporting research… - <a href="https://nida.nih.gov">https://nida.nih.gov</a></p></li>
 * Inside `<li id="refN">` only, an <a> whose visible text is its own href
 * (ignoring a trailing slash) takes the citation before " - " as its text, and
 * the " - https://…" tail goes:
 *   <li id="ref2"><p><a href="https://nida.nih.gov">NIDA. Supporting research…</a>.</p></li>
 * (a citation's closing period sits after the link, the shape Clarion uses on
 * this site's other posts). With no citation text, the domain (nida.nih.gov)
 * becomes the link text. Attributes (rel/target) are kept, the li id is kept
 * so in-text [n] (#refN) anchors still land, and links anywhere else in the
 * body are untouched.
 */

const decode = (s: string) =>
  s
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");

const norm = (s: string) => decode(s).trim().replace(/\/+$/, "");
const stripTags = (s: string) => s.replace(/<[^>]*>/g, "");

function domainOf(href: string): string {
  try {
    return new URL(decode(href)).hostname.replace(/^www\./i, "");
  } catch {
    return href;
  }
}

const ANCHOR = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
// Opening tags (e.g. <p>) ahead of the citation, then the citation, then " - ".
const PREFIX = /^((?:\s*<(?!\/)[^>]+>)*)([\s\S]*?)\s+[-–—]\s*$/;

function fixItem(inner: string): string {
  ANCHOR.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = ANCHOR.exec(inner))) {
    const [whole, attrs, text] = m;
    const href = attrs.match(/\shref=("|')([^"']*)\1/i)?.[2];
    if (!href || /<[a-z]/i.test(text) || norm(text) !== norm(href)) continue;

    const before = inner.slice(0, m.index);
    const after = inner.slice(m.index + whole.length);
    const p = before.match(PREFIX);
    const citation = p ? p[2].trim() : "";
    if (p && stripTags(citation).trim() && !/<\/?a\b/i.test(citation)) {
      // "…Edition." → <a>…Edition</a>. (no period doubled if one follows)
      const dot = /\.$/.test(citation) && !/\.\.\.$/.test(citation);
      const linkText = dot ? citation.slice(0, -1) : citation;
      const tail = dot && !/^\s*\./.test(after) ? "." : "";
      return `${p[1]}<a${attrs}>${linkText}</a>${tail}` + fixItem(after);
    }
    // No citation before the link: name the source by its domain.
    inner = `${before}<a${attrs}>${domainOf(href)}</a>${after}`;
    ANCHOR.lastIndex = before.length;
  }
  return inner;
}

export function fixReferenceLinks(html: string): string {
  if (!html) return html;
  return html.replace(
    /(<li\b[^>]*\bid=("|')ref\d+\2[^>]*>)([\s\S]*?)(<\/li>)/gi,
    (_m, open: string, _q: string, inner: string, close: string) => open + fixItem(inner) + close,
  );
}
