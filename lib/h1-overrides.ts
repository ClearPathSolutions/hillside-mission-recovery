/**
 * Visible-H1 overrides (Semrush "H1 duplicates title" notice).
 *
 * On these pages the <h1> was word-for-word the <title> (minus the brand), so
 * the page offered search engines one phrasing instead of two. Only the
 * visible H1 changes: the <title>, meta description, URL and JSON-LD
 * headline keep using the document's own title.
 *
 * Keyed by root-relative path, no trailing slash. Render `h1For(path, title)`.
 */
export const H1_OVERRIDES: Record<string, string> = {
  // Legacy posts (data/content.json, app/[...slug])
  "/transfer-addiction": "When Old Habits Take New Forms: Understanding Transfer Addiction",
  "/rehab-treatment-for-heroin": "Heroin Addiction: Signs It’s Time for Rehab Treatment",
  "/knowing-when-its-time-to-go-to-a-drug-detox-center": "How to Know When You Need a Drug Detox Center",
  "/how-to-get-a-friend-help-with-their-drug-addiction": "Helping a Friend Get Help for Drug Addiction",
  "/how-the-6-bed-patient-census-at-hillside-mission-ensures-individualized-success-in-mission-viejo":
    "Why Our 6-Bed Patient Census Supports Individualized Success",
  "/how-substance-abuse-treatment-centers-in-orange-county-help-with-addiction":
    "Orange County Substance Abuse Treatment Centers: How They Help",
  // Clarion posts (app/blog/[slug])
  "/blog/rehab-orange-county-ca-support-loved-one-through":
    "Supporting a Loved One Through Rehab in Orange County, CA",
  "/blog/orange-county-rehab-9-signs-s-time-consider-program":
    "Orange County Rehab Programs: 9 Signs It's Time to Consider One",
};

export function h1For(path: string, title: string): string {
  const key = "/" + path.replace(/^\/+|\/+$/g, "");
  return H1_OVERRIDES[key] ?? title;
}
