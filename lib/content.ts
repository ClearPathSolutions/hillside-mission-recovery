import raw from "@/data/content.json";
import { DEFAULT_REVIEWER, resolveReviewer, type Reviewer } from "@/lib/reviewer";

export type Block =
  | { type: "heading"; level: number; text: string }
  | { type: "paragraph"; text: string }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "quote"; text: string }
  | { type: "table"; rows: string[][] }
  // R10 — width/height are the image's true intrinsic size, baked in from the
  // files in public/images so the layout reserves the right box. They were
  // previously hard-coded to 1200x800 for every image, which is wrong for most
  // of them (e.g. ministry-youth.jpg is 588x570, MonicaHMS-scaled.jpeg is portrait).
  | { type: "image"; src: string; alt: string; caption: string; width?: number; height?: number };

export type Doc = {
  slug: string;
  type: "page" | "post" | "staff";
  title: string;
  /** Shorter <title> text where `title` + " | Hillside Mission" would pass 70
   *  characters. Posts render `title` as their H1, so this also keeps the
   *  title tag from duplicating the H1. */
  seoTitle?: string;
  h1: string;
  description: string;
  date: string | null;
  modified: string | null;
  ogImage: string | null;
  category: string | null;
  excerpt: string;
  readMins: number;
  blockCount: number;
  blocks: Block[];
  /** Staff only: job title, and position in the client's requested order. */
  role?: string;
  order?: number;
  /**
   * Staff only, for the bio page's Person schema. Real, verifiable values only
   * (editorial-policy-dev-package/schema/reviewer-person.jsonld); leave unset
   * rather than guess. `credentials` is also appended to the name in bylines,
   * so omit it when the name already carries them (e.g. "…, RADT").
   */
  credentials?: string;
  license?: string;
  sameAs?: string[];
  /**
   * Posts only — the editorial policy's per-post fields. Both people are staff
   * slugs (the part after staff/), so every name links to a bio page. Leave
   * them unset for the defaults: the Editorial Team as author and
   * DEFAULT_REVIEWER (lib/reviewer.ts) as medical reviewer, on every post.
   */
  writtenBy?: string;
  reviewedBy?: string;
  /** YYYY-MM-DD. */
  lastReviewed?: string;
};

const docs = raw as unknown as Record<string, Doc>;

// Pages that have their own bespoke route — excluded from the catch-all renderer.
export const HANDBUILT = new Set([
  "home", "", "about", "contact", "admissions", "tour", "blog", "404-2",
]);

// A6 — conversion pages should neither rank nor pollute conversion tracking.
// Kept here so app/sitemap.ts and the catch-all metadata agree on one list.
export const NOINDEX_SLUGS = new Set(["thank-you"]);

export function keyToSlug(key: string): string {
  return key === "home" ? "" : key;
}

export function getDoc(slug: string): Doc | null {
  const key = slug === "" ? "home" : slug;
  return docs[key] ?? null;
}

export function getDocBySegments(segments: string[]): Doc | null {
  return getDoc(segments.join("/"));
}

// Trailing CTA sections that we render as dedicated bands (HelpBand / InsuranceBand),
// so strip them from the parsed body to avoid duplication.
const CTA_HEADING = /^(help for myself|help for (a )?loved.?-?one|(your )?health insurance can pay for rehab)/i;
const CTA_KICKER = /^(did you know\??|don.?t wait\.?|we.?re here for you\.?)$/i;

// R6 — "Don't Wait Any Longer" headed a CALL NOW / TEXT US button band on the
// WordPress original. The scrape kept the heading but dropped the buttons, so it
// renders as a stray line of body text on 27 pages. The replacement the row asks
// for — the "You don't have to do this alone." section — is the sitewide footer
// CTA, which already appears on every page.
const DROP_LINE = /^don.?t wait any longer\.?$/i;

export function cleanContentBlocks(blocks: Block[]): Block[] {
  const out: Block[] = [];
  let skipping = false;
  for (const b of blocks) {
    if (b.type === "paragraph" && DROP_LINE.test(b.text.trim())) continue;
    if (b.type === "heading" && DROP_LINE.test(b.text.trim())) continue;
    if (b.type === "heading") {
      if (CTA_HEADING.test(b.text)) {
        skipping = true;
        // drop an immediately-preceding kicker paragraph ("Did you know?", "Don't Wait.")
        while (out.length) {
          const last = out[out.length - 1];
          if (last.type === "paragraph" && CTA_KICKER.test(last.text.trim())) out.pop();
          else break;
        }
        continue;
      }
      skipping = false;
    }
    if (skipping) continue;
    out.push(b);
  }
  return out;
}

// Derive a topical category from title/slug keywords (source data lacks clean taxonomy).
export function deriveCategory(doc: Doc): string {
  if (doc.category) return doc.category;
  const t = (doc.title + " " + doc.slug).toLowerCase();
  if (/(mental|anxiety|depress|dual|co-occurring|panic|shame|guilt)/.test(t)) return "Mental Health";
  if (/(insurance|pay|cost|aetna|cigna|magellan|anthem|bcbs)/.test(t)) return "Paying for Rehab";
  if (/(detox|rehab|inpatient|outpatient|treatment|therapy|medication|program|intervention)/.test(t)) return "Treatment";
  if (/(recovery|sober|relapse|aftercare|support|habits|hobbies|community|holiday)/.test(t)) return "Recovery";
  return "Addiction";
}

export const CATEGORIES = ["Addiction", "Recovery", "Treatment", "Mental Health", "Paying for Rehab"];

// V0061 — blog pagination arithmetic, shared by /blog and /blog/page/[page]
// so no post falls between the index and the archive.
//
// /blog server-renders INDEX_COUNT posts (1 featured + BLOG_LIST_INITIAL cards
// in BlogList); the archive picks up from there at PER_PAGE per page.
export const BLOG_LIST_INITIAL = 9;
export const INDEX_COUNT = 1 + BLOG_LIST_INITIAL;
export const PER_PAGE = 12;

/** Total pages including /blog itself as page 1. */
export function archiveTotalPages(totalPosts: number): number {
  return 1 + Math.max(0, Math.ceil((totalPosts - INDEX_COUNT) / PER_PAGE));
}

/** Posts shown on archive page `n` (n >= 2). */
export function archiveSlice<T>(posts: T[], n: number): T[] {
  const start = INDEX_COUNT + (n - 2) * PER_PAGE;
  return posts.slice(start, start + PER_PAGE);
}

export type PostMeta = {
  slug: string;
  title: string;
  excerpt: string;
  date: string | null;
  dateLabel: string;
  ogImage: string | null;
  /** Alt text for the cover; absent means use the title. */
  ogImageAlt?: string;
  category: string;
  readMins: number;
};

function toMeta(doc: Doc): PostMeta {
  return {
    slug: doc.slug,
    title: doc.title,
    excerpt: doc.excerpt,
    date: doc.date,
    dateLabel: doc.date
      ? new Date(doc.date).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })
      : "",
    ogImage: doc.ogImage,
    category: deriveCategory(doc),
    readMins: doc.readMins,
  };
}

export function getAllPosts(): PostMeta[] {
  return Object.values(docs)
    .filter((d) => d.type === "post")
    .map(toMeta)
    .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
}

export function getRecentPosts(n = 3): PostMeta[] {
  return getAllPosts().slice(0, n);
}

export function getRelatedPosts(slug: string, category: string, n = 3): PostMeta[] {
  // Neighbours rather than the first `n` of the category: taking the same top
  // posts every time left most posts linked only from the paginated archive
  // (one internal link each, per the site audit). Each list is rotated to start
  // just after the current post, so links spread across the whole library.
  const all = getAllPosts();
  const rotateAfter = (list: PostMeta[]) => {
    const at = list.findIndex((p) => p.slug === slug);
    const rest = list.filter((p) => p.slug !== slug);
    if (at < 0 || !rest.length) return rest;
    const start = at % rest.length;
    return [...rest.slice(start), ...rest.slice(0, start)];
  };
  const sameCat = rotateAfter(all.filter((p) => p.category === category));
  const others = rotateAfter(all.filter((p) => p.category !== category || p.slug === slug));
  return [...sameCat, ...others].slice(0, n);
}

// All slugs handled by the catch-all route (everything except bespoke pages).
export function getCatchAllSlugs(): string[][] {
  return Object.keys(docs)
    .filter((k) => !HANDBUILT.has(k))
    .map((k) => keyToSlug(k))
    .filter(Boolean)
    .map((slug) => slug.split("/"));
}

export function getDocMeta(slug: string) {
  const doc = getDoc(slug);
  if (!doc) return null;
  return {
    title: doc.title,
    description: doc.description || doc.excerpt,
    ogImage: doc.ogImage,
  };
}

/**
 * The team, in the order the client supplied.
 *
 * Staff documents in data/content.json are the single source: they back both
 * the /about cards and the /staff/<slug> profile pages. Name, role and bio were
 * previously duplicated between a roster array in app/about/page.tsx and these
 * documents, which could silently drift apart.
 */
export type StaffMember = {
  slug: string;
  name: string;
  role: string;
  photo: string | null;
  /** Full bio, one entry per paragraph. The cards show the first. */
  bio: string[];
};

export function getStaffRoster(): StaffMember[] {
  return Object.values(docs)
    .filter((d) => d.type === "staff")
    .sort((a, b) => (a.order ?? 999) - (b.order ?? 999))
    .map((d) => ({
      slug: d.slug.split("/").pop() as string,
      name: d.h1 || d.title,
      role: d.role ?? "",
      photo: d.ogImage,
      bio: d.blocks
        .filter((b): b is Extract<Block, { type: "paragraph" }> => b.type === "paragraph")
        .map((b) => b.text),
    }));
}

/** Someone a post can credit: always a staff document, so always a bio page. */
export type Person = {
  slug: string;
  name: string;
  credentials: string | null;
  role: string;
  bioPath: string;
};

export function getPerson(slug: string): Person {
  const doc = docs[`staff/${slug}`];
  // Fail the build: a byline naming someone without a bio page is exactly
  // what the policy promises never to publish.
  if (!doc || doc.type !== "staff") throw new Error(`Byline references unknown staff slug "${slug}"`);
  return {
    slug,
    name: doc.h1 || doc.title,
    credentials: doc.credentials ?? null,
    role: doc.role ?? "",
    bioPath: `/staff/${slug}`,
  };
}

/** Author line used when a post names no staff writer (matches Clarion's author_name). */
export const EDITORIAL_TEAM = "Hillside Mission Editorial Team";

export type Byline = {
  /** bioPath is null for the Editorial Team, which has no bio page. */
  author: { name: string; bioPath: string | null } | null;
  /** Always set: every post shows a medical reviewer (lib/reviewer.ts). */
  reviewer: Reviewer;
  /** Only a real review date; never invented. */
  lastReviewed: string | null;
  modified: string | null;
};

export function getByline(doc: Doc): Byline {
  if (doc.lastReviewed && !/^\d{4}-\d{2}-\d{2}$/.test(doc.lastReviewed)) {
    throw new Error(`${doc.slug}: lastReviewed must be YYYY-MM-DD, got "${doc.lastReviewed}"`);
  }
  // Resolved so a missing bio page fails the build.
  const reviewerSlug = doc.reviewedBy || DEFAULT_REVIEWER.staffSlug;
  const person = getPerson(reviewerSlug);
  const reviewer =
    reviewerSlug === DEFAULT_REVIEWER.staffSlug
      ? resolveReviewer()
      : { ...resolveReviewer({ name: person.name, url: person.bioPath }), credentials: person.credentials };
  return {
    author: doc.writtenBy ? getPerson(doc.writtenBy) : { name: EDITORIAL_TEAM, bioPath: null },
    reviewer,
    lastReviewed: doc.lastReviewed || null,
    modified: doc.modified,
  };
}

const TITLE_SUFFIX = " | Hillside Mission";

/**
 * Metadata `title` for a page. The layout template appends the brand; where
 * that would push the tag past 70 characters, or the title already carries the
 * brand (some Clarion SEO titles do, which rendered "| Hillside Mission |
 * Hillside Mission"), the title is used as-is instead.
 */
export function metaTitle(title: string): string | { absolute: string } {
  const t = title.trim();
  if (/\|\s*Hillside Mission( Recovery)?$/i.test(t)) return { absolute: t };
  if ((t + TITLE_SUFFIX).length > 70) {
    // A shorter brand keeps the <title> distinct from the <h1> when it fits.
    return { absolute: (t + " | Hillside").length <= 70 ? `${t} | Hillside` : t };
  }
  return t;
}

/** Longest blog-post <title> we aim for (ClickUp 1dfjb8tm5yn). */
export const BLOG_TITLE_MAX = 60;

/**
 * Finished <title> for a blog post (also og:title / twitter:title): the SEO
 * title when set, else the H1. Any brand already on it is stripped, then
 * " | Hillside Mission" or " | Hillside" is added, whichever keeps it within
 * 60 chars, else none. Never truncated, never "…". Pages keep metaTitle().
 */
export function blogPostTitle(h1: string, seoTitle?: string | null): string {
  const base = (seoTitle?.trim() || h1)
    .replace(/\s*[|–—-]\s*Hillside( Mission( Recovery)?)?\s*$/i, "")
    .trim();
  for (const suffix of [TITLE_SUFFIX, " | Hillside"]) {
    if ((base + suffix).length <= BLOG_TITLE_MAX) return base + suffix;
  }
  return base;
}

/** Every staff profile document, for cross-links between bios. */
export function getStaffDocs(): Doc[] {
  return Object.values(docs).filter((d) => d.type === "staff");
}
