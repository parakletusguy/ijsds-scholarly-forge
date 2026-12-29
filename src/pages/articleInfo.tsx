import { useState, useEffect, useMemo, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { 
  getArticle, 
  getArticles, 
  getPartners, 
  Article, 
  Partner 
} from "@/lib/articleService";
import { extractDoiFromSlug, buildArticleSlug } from "@/lib/articleSlug";
import { downloadBibTeX } from "@/lib/bibtexService";
import { validateAndNormalizeOrcid } from "@/lib/doajService";
import { evaluatePublicationReadiness } from "@/lib/ijsds2/publicationReadiness";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { toast } from "@/hooks/use-toast";
import { PaperDownload } from "@/components/papers/PaperDownload";
import { downloadPublishedPdf, publishedPdfUrl } from "@/lib/downloadUtils";
import { BookOpen, Quote, Copy, Share2, ExternalLink, CheckCircle } from "lucide-react";

const JOURNAL_TITLE = "International Journal of Social Work and Development Studies";

const formatCitationDate = (dateStr?: string | null) => {
  if (!dateStr) return "";
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}/${mm}/${dd}`;
  } catch {
    return dateStr;
  }
};

const getAbsolutePdfUrl = (url: string | null | undefined) => {
  if (!url) return "";
  if (url.startsWith("http://") || url.startsWith("https://")) {
    return url;
  }
  const apiBase = import.meta.env.VITE_API_URL || "https://ijsds-database-ftb5hpfrfecegtbz.switzerlandnorth-01.azurewebsites.net";
  const normalizedBase = apiBase.endsWith('/') ? apiBase.slice(0, -1) : apiBase;
  const normalizedUrl = url.startsWith('/') ? url : `/${url}`;
  return `${normalizedBase}${normalizedUrl}`;
};

export const ArticleInfo = () => {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [article, setArticle] = useState<Article | null>(null);
  const [relatedArticles, setRelatedArticles] = useState<Article[]>([]);
  const [_partners, setPartners] = useState<Partner[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  const resolvedPdfUrl = useMemo(() => {
    if (!article) return null;
    if (Array.isArray(article.file_versions) && article.file_versions.length > 0) {
      const published = article.file_versions.find(
        (f) =>
          !f.is_archived &&
          (f.file_type === "application/pdf" || String(f.file_url || "").toLowerCase().includes(".pdf"))
      );
      if (published?.file_url) return published.file_url;
    }
    const raw = String(article.manuscript_file_url || "");
    if (raw.toLowerCase().includes(".pdf")) return raw;
    return null;
  }, [article]);

  const fetchData = useCallback(async () => {
    if (!slug) return;
    setLoadingData(true);
    try {
      let currentArticle: Article | null = null;

      // 1. Try to extract a DOI from the slug (e.g. "some-title-10.5281-zenodo.123456")
      const doi = extractDoiFromSlug(slug);
      if (doi) {
        try {
          const results = await getArticles({ doi });
          if (results.length > 0) currentArticle = results[0];
        } catch {
          // continue fallback lookup
        }
      }

      // 2. Check if slug contains a full 36-char UUID
      if (!currentArticle) {
        const uuidMatch = slug.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
        if (uuidMatch) {
          try {
            currentArticle = await getArticle(uuidMatch[1]);
          } catch {
            // continue fallback lookup
          }
        }
      }

      // 3. Check if slug ends with an 8-char hex prefix (e.g. 10.67007-ijsds-2026-f796bd43)
      if (!currentArticle) {
        const shortIdMatch = slug.match(/([0-9a-f]{8})$/i);
        if (shortIdMatch) {
          try {
            const all = await getArticles({ status: 'published' });
            currentArticle = all.find(a => a.id.toLowerCase().startsWith(shortIdMatch[1].toLowerCase())) || null;
          } catch {
            // continue fallback lookup
          }
        }
      }

      // 4. Fallback: treat slug directly as identifier
      if (!currentArticle) {
        try {
          currentArticle = await getArticle(slug);
        } catch {
          // handled below
        }
      }

      // 5. Ensure full details (including file_versions) are present
      if (currentArticle?.id && (!currentArticle.file_versions || currentArticle.file_versions.length === 0)) {
        try {
          const detail = await getArticle(currentArticle.id);
          if (detail) currentArticle = detail;
        } catch {
          // Keep currentArticle as-is
        }
      }

      setArticle(currentArticle);
      if (!currentArticle) return;

      // Fetch partners and related research in parallel
      const [partnersData, allArticles] = await Promise.all([
        getPartners(),
        getArticles({ status: 'published' }),
      ]);

      setPartners(partnersData);

      // Filter related by same subject area if possible, excluding current
      const related = allArticles
        .filter(a => a.id !== currentArticle!.id && (!currentArticle!.subject_area || a.subject_area === currentArticle!.subject_area))
        .slice(0, 3);

      setRelatedArticles(related.length > 0 ? related : allArticles.filter(a => a.id !== currentArticle!.id).slice(0, 3));

    } catch (error: unknown) {
      console.error("Failed to fetch scholarly record:", error);
      toast({
        title: "Error",
        description: "The article could not be retrieved at this time.",
        variant: "destructive",
      });
      // Delay navigation to let user read the toast
      setTimeout(() => navigate("/"), 2000);
    } finally {
      setLoadingData(false);
    }
  }, [slug, navigate]);

  useEffect(() => {
    if (slug) {
      fetchData();
    }
  }, [slug, fetchData]);

  const scaffolding = useMemo(
    () => (article ? evaluatePublicationReadiness(article).scaffolding : null),
    [article],
  );

  if (loadingData) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-stone-50">
        <LoadingSpinner size="lg" text="Loading article details..." />
      </div>
    );
  }

  if (!article) return null;

  const authors = article.authors || [];
  const canonicalUrl = `https://www.ijsds.org/article/${buildArticleSlug(article)}`;

  const handleBibTeXDownload = () => {
    downloadBibTeX(article);
    toast({ title: "Citation Exported", description: "BibTeX file has been saved to your downloads." });
  };

  const handleCopyApaCitation = async () => {
    if (!scaffolding) return;
    try {
      await navigator.clipboard.writeText(scaffolding.apa7Citation);
      toast({ title: "APA 7th citation copied" });
    } catch {
      toast({ title: "Copy failed", description: "Select and copy the citation text manually.", variant: "destructive" });
    }
  };

  const handleShare = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: article.title, url: canonicalUrl });
        return;
      }
      await navigator.clipboard.writeText(canonicalUrl);
      toast({ title: "Article link copied", description: canonicalUrl });
    } catch {
      // user cancelled native share dialog
    }
  };

  const pubDate = article.publication_date
    ? new Date(article.publication_date).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
    : null;

  const receivedDate = article.submission_date
    ? new Date(article.submission_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    : null;

  const volIssue = [
    article.volume ? `Volume ${article.volume}` : null,
    article.issue ? `Issue ${article.issue}` : null,
    article.page_start && article.page_end ? `pp. ${article.page_start}–${article.page_end}` : null,
    pubDate,
  ].filter(Boolean).join(' • ');

  return (
    <div className="min-h-screen overflow-x-hidden bg-stone-50 text-stone-900 font-body selection:bg-primary/10 selection:text-primary">
      <Helmet>
        <title>{article.title} | IJSDS</title>
        {/* Two route patterns (/article/:slug and /articles/:slug) render this
            page — always canonicalize to the canonical DOI/title slug. */}
        <link rel="canonical" href={canonicalUrl} />
        <meta name="citation_title" content={article.title} />
        {authors.filter((a) => a?.name?.trim()).map((a) => (
          <meta key={a.name} name="citation_author" content={a.name.trim()} />
        ))}
        <meta name="citation_journal_title" content={JOURNAL_TITLE} />
        <meta name="citation_issn" content="3115-6940" />
        <meta name="citation_issn" content="3115-6932" />
        <meta name="citation_publisher" content="Rivers State University" />
        <meta name="citation_volume" content={String(article.volume || "")} />
        <meta name="citation_issue" content={String(article.issue || "")} />
        <meta name="citation_publication_date" content={formatCitationDate(article.publication_date)} />
        <meta name="citation_date" content={formatCitationDate(article.publication_date)} />
        {(article.crossrefDoi || article.doi) && (
          <meta name="citation_doi" content={article.crossrefDoi || article.doi || ""} />
        )}
        {resolvedPdfUrl && (
          <meta name="citation_pdf_url" content={`https://www.ijsds.org/api/pdf/${article.id}.pdf`} />
        )}
        <meta name="citation_language" content="en" />
        {article.page_start && <meta name="citation_firstpage" content={String(article.page_start)} />}
        {article.page_end && <meta name="citation_lastpage" content={String(article.page_end)} />}
        <meta name="citation_abstract_html_url" content={canonicalUrl} />
        <meta name="robots" content="index, follow" />
        <meta property="og:title" content={article.title} />
        <meta property="og:description" content={article.abstract || ''} />
        <meta property="og:type" content="article" />
        <style>{`
          .serif-dropcap::first-letter {
            float: left;
            font-size: 4.5rem;
            line-height: 0.8;
            padding-right: 0.5rem;
            color: #8f3514;
            font-family: 'Newsreader', serif;
          }
        `}</style>
        <script type="application/ld+json">
          {JSON.stringify({
            "@context": "https://schema.org",
            "@type": "ScholarlyArticle",
            "headline": article.title,
            "abstract": article.abstract,
            "license": "https://creativecommons.org/licenses/by/4.0/",
            "author": authors.map((author) => {
              const orcid = validateAndNormalizeOrcid(author.orcid).normalized;
              return {
                "@type": "Person",
                "name": author.name,
                ...(orcid ? { "sameAs": orcid } : {}),
                "affiliation": author.affiliation ? {
                  "@type": "Organization",
                  "name": author.affiliation
                } : undefined
              };
            }),
            "datePublished": article.publication_date,
            "publisher": {
              "@type": "Organization",
              "name": "Rivers State University"
            },
            "isPartOf": {
              "@type": "Periodical",
              "name": "International Journal of Social Work and Development Studies",
              "issn": ["3115-6940", "3115-6932"]
            },
            ...(article.page_start && { "pageStart": article.page_start.toString() }),
            ...(article.page_end && { "pageEnd": article.page_end.toString() })
          })}
        </script>
      </Helmet>



      <main className="max-w-7xl mx-auto px-4 sm:px-8 mt-12 lg:mt-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-16">

          {/* Article Main Column */}
          <article className="lg:col-span-8">
            {/* Article Type Badge */}
            <div className="flex items-center gap-3 mb-8">
              <span className="text-[10px] uppercase tracking-[0.2em] font-bold text-primary bg-primary/5 px-3 py-1 rounded-full">
                {article.subject_area || "Original Research"}
              </span>
              {volIssue && (
                <span className="text-xs text-stone-500 font-medium">{volIssue}</span>
              )}
            </div>

            {/* Title */}
            <h1 className="font-headline text-2xl sm:text-3xl md:text-4xl leading-tight text-stone-900 mb-6 tracking-tight">
              {article.title}
            </h1>

            {/* Authors & Affiliations */}
            <div className="flex flex-col gap-4 mb-8">
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                {authors.map((author, idx) => {
                  const orcidUrl = validateAndNormalizeOrcid(author.orcid).normalized;
                  return (
                    <div key={idx} className="inline-flex items-center gap-1.5">
                      <span className="font-semibold text-base text-stone-900">
                        {author.name}
                      </span>
                      <sup className="text-primary font-bold">{idx + 1}{idx === 0 && article.corresponding_author_email ? '*' : ''}</sup>
                      {orcidUrl && (
                        <a
                          href={orcidUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={`ORCID: ${orcidUrl}`}
                          className="text-[10px] font-mono text-emerald-700 border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 hover:bg-emerald-100 transition-colors"
                        >
                          ORCID
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="space-y-2 text-sm text-stone-500 font-medium leading-relaxed max-w-2xl">
                {authors.map((author, idx) => (
                  <p key={idx}>{idx + 1}. {author.affiliation || "Faculty of Social Sciences"}</p>
                ))}
                {article.corresponding_author_email && (
                  <p className="pt-2 italic text-primary/80">
                    * Corresponding author: {article.corresponding_author_email}
                  </p>
                )}
              </div>
            </div>

            {/* Download Button */}
            {resolvedPdfUrl && (
              <div className="mb-8">
                <a
                  href={publishedPdfUrl(article.id)}
                  onClick={(e) => {
                    e.preventDefault();
                    downloadPublishedPdf(article.id, article.title);
                  }}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-primary text-white rounded-none border border-primary hover:bg-white hover:text-primary px-6 py-3.5 text-[10px] font-bold uppercase tracking-[0.2em] items-center gap-2.5 transition-colors inline-flex"
                >
                  <BookOpen className="w-4 h-4" />
                  Download Full Text
                </a>
              </div>
            )}

            {/* Abstract */}
            <div className="bg-stone-100 p-6 sm:p-8 mb-10">
              <h2 className="font-headline text-xl mb-4 text-primary">Abstract</h2>
              <p className="font-body text-[15px] leading-relaxed text-stone-600 max-w-[68ch]">
                {article.abstract}
              </p>
              {article.keywords && article.keywords.length > 0 && (
                <div className="mt-6 pt-6 border-t border-stone-200 flex flex-wrap gap-2 items-center">
                  <span className="text-[10px] font-bold text-stone-400 uppercase tracking-widest mr-1">Keywords</span>
                  {article.keywords.map(kw => (
                    <span key={kw} className="px-2.5 py-1 bg-white border border-stone-200 text-xs text-stone-600">
                      {kw}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* CrossRef DOI block */}
            {article.crossrefDoi && (
              <div className="mt-2 mb-10 py-5 border-t border-b border-stone-100 flex items-start gap-3">
                <CheckCircle size={15} className="text-emerald-500 mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <p className="text-[9px] font-bold uppercase tracking-[0.25em] text-stone-400 mb-1.5">CrossRef Registered DOI</p>
                  <a
                    href={`https://doi.org/${article.crossrefDoi}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group font-mono text-sm break-all"
                  >
                    <span className="text-stone-400">https://doi.org/</span>
                    <span className="text-stone-700 underline underline-offset-2 decoration-stone-200 group-hover:text-primary group-hover:decoration-primary transition-colors">{article.crossrefDoi}</span>
                  </a>
                </div>
              </div>
            )}

            {/* Canonical APA 7th Citation & Open Access Rights */}
            {scaffolding && (
              <div className="mb-10 bg-white border border-stone-200 p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone-500">
                    How to Cite (APA 7th)
                  </p>
                  <button
                    type="button"
                    onClick={handleCopyApaCitation}
                    className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-primary hover:underline"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Copy citation
                  </button>
                </div>
                <p className="text-sm text-stone-700 leading-relaxed select-all">
                  {scaffolding.apa7Citation}
                </p>
                <p className="pt-2 border-t border-stone-100 text-xs text-stone-500">
                  {scaffolding.copyrightNotice}{" "}
                  <a
                    href={scaffolding.licenseUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary underline underline-offset-2"
                  >
                    CC BY 4.0
                  </a>
                </p>
              </div>
            )}

            {/* Article Footer */}
            <div className="mt-10 pt-10 border-t border-stone-100 flex justify-between items-center">
              <div className="flex gap-5">
                <button
                  type="button"
                  onClick={handleCopyApaCitation}
                  className="flex items-center gap-2 text-stone-500 hover:text-primary transition-colors"
                >
                  <Copy className="w-4 h-4" />
                  <span className="text-xs font-bold uppercase tracking-wider">Copy APA 7</span>
                </button>
                <button
                  type="button"
                  onClick={handleShare}
                  className="flex items-center gap-2 text-stone-500 hover:text-primary transition-colors"
                >
                  <Share2 className="w-4 h-4" />
                  <span className="text-xs font-bold uppercase tracking-wider">Share</span>
                </button>
              </div>
            </div>
          </article>

          {/* Sidebar */}
          <aside className="lg:col-span-4">
            <div className="lg:sticky lg:top-24 space-y-8 lg:space-y-12">

              {/* Actions Card */}
              <div className="bg-white border border-stone-200 p-6">
                <div className="flex flex-col gap-2.5">
                  <PaperDownload
                    published
                    articleId={article.id}
                    manuscriptFileUrl={article.manuscript_file_url}
                    title={article.title}
                    className="w-full py-3 bg-primary text-white text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors"
                  />
                  <button
                    onClick={handleBibTeXDownload}
                    className="w-full py-3 border border-stone-200 text-primary text-sm font-semibold flex items-center justify-center gap-2.5 hover:bg-primary/5 transition-colors"
                  >
                    <Quote className="w-4 h-4" />
                    Export BibTeX
                  </button>
                </div>

                <div className="mt-6 space-y-3 border-t border-stone-100 pt-6">
                  {receivedDate && (
                    <div className="flex justify-between text-sm items-center">
                      <span className="text-stone-500">Submitted</span>
                      <span className="font-medium text-stone-800">{receivedDate}</span>
                    </div>
                  )}
                  {pubDate && (
                    <div className="flex justify-between text-sm items-center">
                      <span className="text-stone-500">Published</span>
                      <span className="font-bold">{pubDate}</span>
                    </div>
                  )}
                  {article.subject_area && (
                    <div className="flex justify-between text-sm items-center">
                      <span className="text-stone-500">Section</span>
                      <span className="font-bold">{article.subject_area}</span>
                    </div>
                  )}
                  {(article.volume || article.issue) && (
                    <div className="flex justify-between text-sm items-center">
                      <span className="text-stone-500">Issue</span>
                      <span className="font-bold">
                        Vol {article.volume || '—'}, Iss {article.issue || '—'}
                        {article.page_start && article.page_end ? ` (pp. ${article.page_start}–${article.page_end})` : ''}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm items-center">
                    <span className="text-stone-500">License</span>
                    <a
                      href="https://creativecommons.org/licenses/by/4.0/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-primary hover:underline"
                    >
                      CC BY 4.0
                    </a>
                  </div>
                </div>
              </div>



              {/* Related Research */}
              <div>
                <h3 className="text-sm font-bold uppercase tracking-widest text-stone-500 mb-8 pb-2 border-b border-stone-200">
                  Related Research
                </h3>
                <div className="space-y-10">
                  {relatedArticles.length > 0 ? relatedArticles.map((ra) => (
                    <button
                      key={ra.id}
                      onClick={() => navigate(`/article/${buildArticleSlug(ra)}`)}
                      className="group block text-left w-full"
                    >
                      <span className="text-[10px] uppercase font-bold text-primary tracking-tighter mb-2 block">
                        {ra.subject_area || "Research Article"}
                      </span>
                      <h4 className="font-headline text-lg leading-snug group-hover:text-primary transition-colors">
                        {ra.title}
                      </h4>
                      <div className="flex items-center justify-between mt-2">
                        <p className="text-xs text-stone-500">
                          By {ra.authors?.[0]?.name || "IJSDS Editorial"}{ra.authors && ra.authors.length > 1 ? ' et al.' : ''}{ra.publication_date ? ` (${new Date(ra.publication_date).getFullYear()})` : ''}
                        </p>
                        {ra.crossrefDoi && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="bg-primary/5 text-[9px] font-bold text-primary px-2 py-0.5 rounded flex items-center gap-1 uppercase tracking-widest"
                          >
                            <ExternalLink size={8} />
                            DOI
                          </div>
                        )}
                      </div>
                    </button>
                  )) : (
                    <p className="text-xs text-stone-500 italic">No related articles found.</p>
                  )}
                </div>
              </div>

            </div>
          </aside>
        </div>
      </main>
    </div>
  );
};
