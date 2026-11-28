import type { Article, ArticleAuthor } from "@/lib/articleService";
import { buildArticleSlug } from "@/lib/articleSlug";
import { stripHtml, validateAndNormalizeOrcid } from "@/lib/doajService";
import { JOURNAL, SITE_URL } from "@/lib/journalFacts";

export type ReadinessSeverity = "pass" | "warning" | "blocker";

export interface PublicationReadinessItem {
  id: string;
  label: string;
  severity: ReadinessSeverity;
  detail: string;
  fixTab?: "editing" | "authors" | "issues" | "doi" | "doaj";
}

export interface PublicationScaffoldingSnapshot {
  journalTitle: string;
  issnPrint: string;
  issnOnline: string;
  publisher: string;
  volume: number | null;
  issue: number | null;
  pageRange: string | null;
  doi: string | null;
  doiUrl: string | null;
  canonicalUrl: string;
  license: string;
  licenseUrl: string;
  copyrightNotice: string;
  apa7Citation: string;
  cleanedAuthors: Array<{
    name: string;
    affiliation: string | null;
    orcidUrl: string | null;
  }>;
  receivedDate: string | null;
  publicationDate: string | null;
}

export interface PublicationReadinessReport {
  readyForTypesetting: boolean;
  readyForRelease: boolean;
  blockerCount: number;
  warningCount: number;
  passCount: number;
  items: PublicationReadinessItem[];
  scaffolding: PublicationScaffoldingSnapshot;
}

const TITLE_PREFIX_REGEX = /\b(?:Dr\.|Prof\.|Professor|Engr\.|Rev\.|Mr\.|Mrs\.|Ms\.)\s+/gi;
const DEGREE_SUFFIX_REGEX = /(?:,\s*|\s+\()(?:PhD|Ph\.D\.|MSc|M\.Sc\.|BSc|B\.Sc\.|MD|Esq\.|BL)\)?/gi;

/**
 * Strips academic titles/degrees from an author display name so published PDFs,
 * Google Scholar Highwire tags, and Crossref/DOAJ metadata remain consistent.
 */
export function cleanAuthorDisplayName(rawName: string): string {
  return stripHtml(rawName)
    .replace(DEGREE_SUFFIX_REGEX, "")
    .replace(TITLE_PREFIX_REGEX, "")
    .replace(/\s+/g, " ")
    .replace(/[,\s]+$/, "")
    .trim();
}

/**
 * Formats an author list into APA 7th citation author format (e.g., "Ogbanga, M. M., & Nwosu, A.").
 */
export function formatApa7Authors(authors: Array<{ name: string }>): string {
  const formatted = authors
    .map((a) => cleanAuthorDisplayName(a.name))
    .filter(Boolean)
    .map((name) => {
      if (name.includes(",")) {
        const [surname, ...rest] = name.split(",").map((p) => p.trim()).filter(Boolean);
        const initials = rest
          .join(" ")
          .split(/\s+/)
          .filter(Boolean)
          .map((token) => `${token.charAt(0).toUpperCase()}.`)
          .join(" ");
        return initials ? `${surname}, ${initials}` : surname;
      }
      const parts = name.split(/\s+/).filter(Boolean);
      if (parts.length === 1) return parts[0];
      const surname = parts[parts.length - 1];
      const initials = parts
        .slice(0, -1)
        .map((token) => `${token.charAt(0).toUpperCase()}.`)
        .join(" ");
      return `${surname}, ${initials}`;
    });

  if (formatted.length === 0) return "IJSDS Author";
  if (formatted.length === 1) return formatted[0];
  if (formatted.length === 2) return `${formatted[0]}, & ${formatted[1]}`;
  if (formatted.length <= 20) {
    return `${formatted.slice(0, -1).join(", ")}, & ${formatted[formatted.length - 1]}`;
  }
  return `${formatted.slice(0, 19).join(", ")}, ... ${formatted[formatted.length - 1]}`;
}

/**
 * Deterministically evaluates whether an accepted article has every verified element
 * required to make it publication-ready (Stage 6 scaffolding & indexing completeness)
 * and builds the canonical publication metadata snapshot without LLM inference.
 */
export function evaluatePublicationReadiness(
  article: Article & {
    funding_info?: string | null;
    conflicts_of_interest?: string | null;
  },
): PublicationReadinessReport {
  const items: PublicationReadinessItem[] = [];

  const cleanTitle = stripHtml(article.title);
  const cleanAbstract = stripHtml(article.abstract);
  const abstractWordCount = cleanAbstract ? cleanAbstract.split(/\s+/).filter(Boolean).length : 0;

  // 1. Title & Abstract
  if (!cleanTitle) {
    items.push({
      id: "title",
      label: "Article title",
      severity: "blocker",
      detail: "Article title is missing.",
      fixTab: "editing",
    });
  } else {
    items.push({
      id: "title",
      label: "Article title",
      severity: "pass",
      detail: "Title present and clean for PDF masthead and Crossref/DOAJ.",
    });
  }

  if (!cleanAbstract) {
    items.push({
      id: "abstract",
      label: "Structured abstract",
      severity: "blocker",
      detail: "Abstract is missing (mandatory for publication PDF, Crossref, and DOAJ).",
      fixTab: "editing",
    });
  } else if (abstractWordCount < 100 || abstractWordCount > 350) {
    items.push({
      id: "abstract",
      label: "Structured abstract",
      severity: "warning",
      detail: `Abstract is ${abstractWordCount} words (IJSDS guideline: 250–300 words).`,
      fixTab: "editing",
    });
  } else {
    items.push({
      id: "abstract",
      label: "Structured abstract",
      severity: "pass",
      detail: `${abstractWordCount} words verified.`,
    });
  }

  // 2. Keywords
  const keywords = Array.isArray(article.keywords)
    ? article.keywords.map((k) => stripHtml(k)).filter(Boolean)
    : [];
  if (keywords.length === 0) {
    items.push({
      id: "keywords",
      label: "Keywords (5–7)",
      severity: "warning",
      detail: "No keywords recorded. Add 5–7 keywords for indexing and JATS XML.",
      fixTab: "editing",
    });
  } else if (keywords.length < 3 || keywords.length > 8) {
    items.push({
      id: "keywords",
      label: "Keywords (5–7)",
      severity: "warning",
      detail: `${keywords.length} keywords recorded (guideline: 5–7).`,
      fixTab: "editing",
    });
  } else {
    items.push({
      id: "keywords",
      label: "Keywords (5–7)",
      severity: "pass",
      detail: `${keywords.length} keywords ready for masthead and JATS XML.`,
    });
  }

  // 3. Authors, affiliations & ORCIDs
  const rawAuthors: ArticleAuthor[] = Array.isArray(article.authors) ? article.authors : [];
  const cleanedAuthors = rawAuthors
    .map((a) => {
      const orcidCheck = validateAndNormalizeOrcid(a.orcid);
      return {
        name: cleanAuthorDisplayName(a.name ?? ""),
        affiliation: a.affiliation ? stripHtml(a.affiliation) : null,
        orcidUrl: orcidCheck.isValid ? orcidCheck.normalized : null,
        invalidOrcid: !orcidCheck.isValid ? a.orcid ?? null : null,
      };
    })
    .filter((a) => a.name.length > 0);

  const missingAffiliations = cleanedAuthors.filter((a) => !a.affiliation).length;
  const invalidOrcids = cleanedAuthors.filter((a) => a.invalidOrcid).map((a) => a.invalidOrcid);

  if (cleanedAuthors.length === 0) {
    items.push({
      id: "authors",
      label: "Authors, affiliations & ORCIDs",
      severity: "blocker",
      detail: "At least one named author is required before typesetting.",
      fixTab: "authors",
    });
  } else if (invalidOrcids.length > 0) {
    items.push({
      id: "authors",
      label: "Authors, affiliations & ORCIDs",
      severity: "warning",
      detail: `${cleanedAuthors.length} author(s), but invalid ORCID format found (${invalidOrcids.join(", ")}).`,
      fixTab: "authors",
    });
  } else if (missingAffiliations > 0) {
    items.push({
      id: "authors",
      label: "Authors, affiliations & ORCIDs",
      severity: "warning",
      detail: `${missingAffiliations} of ${cleanedAuthors.length} author(s) missing institutional affiliation.`,
      fixTab: "authors",
    });
  } else {
    const orcidCount = cleanedAuthors.filter((a) => !!a.orcidUrl).length;
    items.push({
      id: "authors",
      label: "Authors, affiliations & ORCIDs",
      severity: "pass",
      detail: `${cleanedAuthors.length} author(s) with affiliations (${orcidCount} linked ORCID iD${orcidCount === 1 ? "" : "s"}).`,
    });
  }

  // 4. Volume, Issue & Page Numbers
  const hasVolIssue = Boolean(article.volume && article.issue);
  const hasPageRange = Boolean(article.page_start && article.page_end);
  if (!hasVolIssue) {
    items.push({
      id: "issue",
      label: "Volume, issue & pagination",
      severity: "blocker",
      detail: "Assign Volume and Issue first (required before DOI minting and running headers).",
      fixTab: "issues",
    });
  } else if (!hasPageRange) {
    items.push({
      id: "issue",
      label: "Volume, issue & pagination",
      severity: "warning",
      detail: `Vol. ${article.volume}, Issue ${article.issue} assigned — page start/end will be finalized at proof lock.`,
      fixTab: "issues",
    });
  } else {
    items.push({
      id: "issue",
      label: "Volume, issue & pagination",
      severity: "pass",
      detail: `Vol. ${article.volume}, Issue ${article.issue}, pp. ${article.page_start}–${article.page_end}.`,
    });
  }

  // 5. Crossref DOI
  const activeDoi = article.crossrefDoi || article.doi || null;
  if (!activeDoi) {
    items.push({
      id: "doi",
      label: "Crossref DOI (10.67007)",
      severity: "blocker",
      detail: "Crossref DOI not registered yet. Required for final PDF citation block and 28th batch release.",
      fixTab: "doi",
    });
  } else if (article.crossref_status === "FAILED") {
    items.push({
      id: "doi",
      label: "Crossref DOI (10.67007)",
      severity: "blocker",
      detail: `DOI ${activeDoi} deposit failed (${article.crossref_message ?? "check Crossref tab"}).`,
      fixTab: "doi",
    });
  } else {
    items.push({
      id: "doi",
      label: "Crossref DOI (10.67007)",
      severity: "pass",
      detail: `DOI ${activeDoi} (${article.crossref_status ?? "assigned"}).`,
    });
  }

  // 6. Manuscript Source File
  const hasSourceFile =
    Boolean(article.manuscript_file_url) ||
    (Array.isArray(article.file_versions) && article.file_versions.some((f) => !f.is_archived));
  items.push(
    hasSourceFile
      ? {
          id: "source_file",
          label: "Accepted manuscript source",
          severity: "pass",
          detail: "Accepted source file available for canonical parsing and copyediting.",
        }
      : {
          id: "source_file",
          label: "Accepted manuscript source",
          severity: "blocker",
          detail: "No active manuscript file attached to this article.",
          fixTab: "editing",
        },
  );

  // 7. Mandatory Declarations (Never fabricated by AI)
  const missingDeclarations: string[] = [];
  if (!article.funding_info) missingDeclarations.push("Funding");
  if (!article.conflicts_of_interest) missingDeclarations.push("Conflicts of Interest");
  if (missingDeclarations.length > 0) {
    items.push({
      id: "declarations",
      label: "Ethics, funding & COI declarations",
      severity: "warning",
      detail: `Not explicitly recorded in metadata: ${missingDeclarations.join(", ")}. Confirm in manuscript text or query author—AI will never fabricate declarations.`,
      fixTab: "editing",
    });
  } else {
    items.push({
      id: "declarations",
      label: "Ethics, funding & COI declarations",
      severity: "pass",
      detail: "Funding and conflict-of-interest declarations verified in record.",
    });
  }

  const pubDateObj = article.publication_date ? new Date(article.publication_date) : new Date();
  const year = Number.isNaN(pubDateObj.getTime()) ? new Date().getFullYear() : pubDateObj.getFullYear();
  const pageRange =
    article.page_start && article.page_end ? `${article.page_start}–${article.page_end}` : null;
  const doiUrl = activeDoi ? `https://doi.org/${activeDoi}` : null;
  const canonicalUrl = `${SITE_URL}/article/${buildArticleSlug(article)}`;

  const apaAuthors = formatApa7Authors(cleanedAuthors);
  const volIssueText = article.volume
    ? article.issue
      ? `${article.volume}(${article.issue})`
      : `${article.volume}`
    : "[Vol(Issue)]";
  const pageText = pageRange ? `, ${pageRange}` : "";
  const doiSuffix = doiUrl ? ` ${doiUrl}` : ` ${canonicalUrl}`;

  const apa7Citation = `${apaAuthors} (${year}). ${cleanTitle || "[Article Title]"}. ${JOURNAL.title}, ${volIssueText}${pageText}.${doiSuffix}`;

  const blockerCount = items.filter((i) => i.severity === "blocker").length;
  const warningCount = items.filter((i) => i.severity === "warning").length;
  const passCount = items.filter((i) => i.severity === "pass").length;

  // Typesetting can begin once title/abstract/authors/source exist; release requires zero blockers (including Vol/Issue & DOI).
  const typesettingBlockerIds = new Set(["title", "abstract", "authors", "source_file"]);
  const readyForTypesetting = !items.some(
    (i) => i.severity === "blocker" && typesettingBlockerIds.has(i.id),
  );

  return {
    readyForTypesetting,
    readyForRelease: blockerCount === 0,
    blockerCount,
    warningCount,
    passCount,
    items,
    scaffolding: {
      journalTitle: JOURNAL.title,
      issnPrint: JOURNAL.issnPrint,
      issnOnline: JOURNAL.issnOnline,
      publisher: "Rivers State University",
      volume: article.volume ?? null,
      issue: article.issue ?? null,
      pageRange,
      doi: activeDoi,
      doiUrl,
      canonicalUrl,
      license: JOURNAL.licence,
      licenseUrl: JOURNAL.licenceUrl,
      copyrightNotice: `© ${year} The Author(s). Published by ${JOURNAL.title} under ${JOURNAL.licence}.`,
      apa7Citation,
      cleanedAuthors: cleanedAuthors.map(({ name, affiliation, orcidUrl }) => ({
        name,
        affiliation,
        orcidUrl,
      })),
      receivedDate: article.submission_date ?? null,
      publicationDate: article.publication_date ?? null,
    },
  };
}
