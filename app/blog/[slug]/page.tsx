import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getClarionPost, getClarionPosts, clarionCategory, processBodyHtml, coverAlt, ownOrigin } from "@/lib/clarion";
import { getAllPosts, getDoc, blogPostTitle, EDITORIAL_TEAM, type Byline } from "@/lib/content";
import { defaultOgImage } from "@/lib/media";
import { resolveReviewer, reviewerSchema } from "@/lib/reviewer";
import { cleanCmsHtml } from "@/lib/cmsHtml";
import { fixReferenceLinks } from "@/lib/references";
import { h1For } from "@/lib/h1-overrides";
import { isOptimizableImage } from "@/lib/image-hosts";
import { site } from "@/lib/site";
import PostCard from "@/components/PostCard";
import { ContentSidebar } from "@/components/Sidebar";
import { InsuranceBand } from "@/components/CTABands";
import { IconClock, IconArrow } from "@/components/Icons";
import ArticleByline from "@/components/ArticleByline";

// Clarion posts are fetched on demand; allow slugs not known at build time.
export const dynamicParams = true;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = await getClarionPost(slug);
  if (!post) return {};
  // Clarion meta_title when set, else the H1; brand only within 60 chars
  // (ClickUp 1dfjb8tm5yn). Same string for <title>, og: and twitter:.
  const title = blogPostTitle(post.title, post.seo_meta?.title);
  const description = post.seo_meta?.description || post.excerpt;
  const image = post.cover_image_url ? ownOrigin(post.cover_image_url) : undefined;
  return {
    title: { absolute: title },
    description,
    openGraph: {
      title,
      description,
      images: image ? [{ url: image, alt: coverAlt(post) }] : undefined,
      type: "article",
    },
    // The layout's twitter block hard-codes the homepage title; restate it here.
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image ?? defaultOgImage],
    },
    alternates: { canonical: `/blog/${slug}` },
  };
}

export default async function ClarionArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = await getClarionPost(slug);
  if (!post) notFound();

  const category = clarionCategory(post);
  const dateLabel = post.published_at
    ? new Date(post.published_at).toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : "";
  const words = post.body_html.replace(/<[^>]+>/g, " ").trim().split(/\s+/).filter(Boolean).length;
  const readMins = Math.max(1, Math.round(words / 200));
  // Related: the next two Clarion posts after this one (wrapping round), then a
  // curated article. It used to be the same three newest curated posts on every
  // Clarion post, which left the Clarion posts themselves linked only from the
  // blog index.
  const clarionPosts = await getClarionPosts();
  const ownSlug = `blog/${slug}`;
  const at = clarionPosts.findIndex((p) => p.slug === ownSlug);
  const otherClarion = clarionPosts.filter((p) => p.slug !== ownSlug);
  const nextClarion =
    otherClarion.length <= 2
      ? otherClarion
      : [0, 1].map((i) => otherClarion[(Math.max(at, 0) + i) % otherClarion.length]);
  const curated = getAllPosts();
  const related = [...nextClarion, ...curated].slice(0, 3);

  // Clarion writes internal links on whichever host the author pasted, marks
  // every link nofollow and leaves inline images without alt text; normalise
  // that first. Links to posts that exist on sister sites but not here (e.g.
  // /blog/what-to-expect-first-30-days-of-treatment, a 404) go to the blog.
  const clarionSlugs = new Set(clarionPosts.map((p) => `/${p.slug}`));
  // Same byline as the content.json posts. Each reviewer field Clarion leaves
  // empty is filled from the site default (lib/reviewer.ts).
  const authorName = post.author_name?.trim() || EDITORIAL_TEAM;
  const byline: Byline = {
    author: { name: authorName, bioPath: null },
    reviewer: resolveReviewer({
      name: post.medically_reviewed_by,
      credentials: post.medically_reviewed_by_credentials,
      url: post.medically_reviewed_by_url,
    }),
    lastReviewed: null,
    modified: null,
  };
  // The byline already shows the reviewer; drop a reviewer paragraph that a
  // body may carry so it never appears twice.
  const bodyNoReviewer = post.body_html.replace(
    /<p\b[^>]*>\s*(?:<[^>]+>\s*)*Medically reviewed by[\s\S]*?<\/p>/gi,
    "",
  );
  const url = `${site.url}/blog/${slug}`;
  const orgRef = { "@id": `${site.url}/#organization` };

  const cleaned = cleanCmsHtml(bodyNoReviewer, {
    siteUrl: site.url,
    trailingSlash: false,
    fallbackAlt: post.title,
    fallbackPath: "/blog",
    isMissing: (path) =>
      path.startsWith("/blog/") &&
      !path.startsWith("/blog/page/") &&
      !clarionSlugs.has(path) &&
      !getDoc(path.slice(1)),
  });
  // Inject heading ids + build the "On this page" TOC from the raw body_html.
  // References whose link text is a bare URL get their citation as the text.
  const { html: bodyHtml, toc } = processBodyHtml(fixReferenceLinks(cleaned));

  return (
    <>
      {/* Same shape as the content.json posts' ArticleSchema: a MedicalWebPage
          carrying the review, with the BlogPosting as its main entity. */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@graph": [
              {
                "@type": "MedicalWebPage",
                "@id": `${url}#webpage`,
                url,
                name: post.title,
                reviewedBy: reviewerSchema(byline.reviewer),
                publisher: orgRef,
              },
              {
                "@type": "BlogPosting",
                "@id": `${url}#article`,
                headline: post.title,
                mainEntityOfPage: { "@id": `${url}#webpage` },
                ...(post.published_at ? { datePublished: post.published_at } : {}),
                ...(post.cover_image_url ? { image: ownOrigin(post.cover_image_url) } : {}),
                author: { "@type": "Organization", name: authorName },
                publisher: orgRef,
              },
            ],
          }),
        }}
      />
      {/* Article header — matches the curated article layout */}
      <section className="relative isolate overflow-hidden bg-ink text-white">
        {post.cover_image_url && (
          <>
            {isOptimizableImage(post.cover_image_url) ? (
              <Image
                src={post.cover_image_url}
                alt={coverAlt(post)}
                fill
                priority
                sizes="100vw"
                className="object-cover opacity-25"
              />
            ) : (
              // Host isn't in the optimizer allowlist — render unoptimized rather than throw.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={post.cover_image_url}
                alt={coverAlt(post)}
                className="absolute inset-0 h-full w-full object-cover opacity-25"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-b from-ink/85 via-ink/80 to-ink" />
          </>
        )}
        <div className="container-x relative pt-32 pb-14 md:pt-40 md:pb-20">
          <nav aria-label="Breadcrumb" className="mb-5">
            <ol className="flex flex-wrap items-center gap-2 text-xs text-cream/60">
              <li>
                <Link href="/" className="hover:text-teal-bright">Home</Link>
              </li>
              <li className="text-cream/30">/</li>
              <li>
                <Link href="/blog" className="hover:text-teal-bright">Blog</Link>
              </li>
            </ol>
          </nav>
          <span className="rounded-full bg-teal/20 px-3 py-1 text-xs font-semibold text-teal-bright">
            {category}
          </span>
          <h1 className="mt-4 max-w-4xl text-3xl leading-[1.08] md:text-5xl">{h1For(`/blog/${slug}`, post.title)}</h1>
          <div className="max-w-4xl text-cream/85">
            <ArticleByline byline={byline} />
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-cream/70">
            {dateLabel && <span>{dateLabel}</span>}
            <span className="flex items-center gap-1.5">
              <IconClock className="h-4 w-4" /> {readMins} min read
            </span>
          </div>
        </div>
      </section>

      {/* Body — two-column layout matching the curated ArticlePage */}
      <section className="bg-cream">
        <div className="container-x grid gap-12 py-16 md:py-20 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-14">
          <article className="reveal min-w-0 max-w-2xl">
            <div className="clarion-prose" dangerouslySetInnerHTML={{ __html: bodyHtml }} />
            <div className="mt-12 rounded-2xl border border-line bg-white p-7">
              <h3 className="text-xl text-ink">Ready to take the next step?</h3>
              <p className="mt-2 text-ink/70">
                If you or someone you love is struggling, Hillside Mission is here to help —
                confidentially, 24/7.
              </p>
              <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                <a href={site.phoneHref} className="btn btn-primary" suppressHydrationWarning>Call {site.phone}</a>
                <Link href="/admissions#verify-insurance" className="btn btn-ghost">Verify insurance</Link>
              </div>
            </div>
          </article>
          <div className="reveal">
            <ContentSidebar toc={toc} />
          </div>
        </div>
      </section>

      {/* Related */}
      {related.length > 0 && (
        <section className="bg-cream-deep">
          <div className="container-x py-16 md:py-24">
            <div className="flex items-end justify-between">
              <h2 className="text-2xl md:text-3xl">Keep reading</h2>
              <Link
                href="/blog"
                className="hidden items-center gap-1.5 text-sm font-semibold text-teal sm:inline-flex"
              >
                All articles <IconArrow className="h-4 w-4" />
              </Link>
            </div>
            <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((p) => (
                <PostCard key={p.slug} post={p} />
              ))}
            </div>
          </div>
        </section>
      )}

      <InsuranceBand />
    </>
  );
}
