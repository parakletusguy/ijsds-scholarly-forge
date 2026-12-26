// Server-renders the <head> of the article page for Google Scholar and search bots.
//
// Google Scholar's crawler does not execute JavaScript, so it cannot read citation
// metadata from the React app. This function serves the normal SPA shell with Highwire Press
// and Dublin Core tags injected into <head>, so crawlers read raw HTML tags.

const API_URL =
  process.env.VITE_API_URL ||
  'https://ijsds-database-ftb5hpfrfecegtbz.switzerlandnorth-01.azurewebsites.net';

const SITE_URL = 'https://www.ijsds.org';
const JOURNAL_TITLE = 'International Journal of Social Work and Development Studies';
const PUBLISHER = 'Rivers State University';

/**
 * Escapes characters for HTML attribute values enclosed in double quotes.
 * NOTE: Single quote/apostrophe (') is intentionally NOT escaped to &apos;
 * because Google Scholar indexes the literal attribute value string, and
 * escaping &apos; breaks title and author string matching.
 */
const esc = (value: unknown) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

// ---- Author name cleaning: copy of src/lib/authorNames.ts (this function cannot import from src/).
// Strips honorifics and degrees: "Dr. Ada Obi (PhD)" -> "Ada Obi". Keep in sync with that file.

// Prefix titles. Matched case-insensitively, with or without a trailing full stop.
const PREFIX_TITLES = [
  // Academic and professional
  'Dr', 'Doctor', 'Prof', 'Professor', 'Assoc Prof', 'Associate Professor', 'Asst Prof',
  'Assistant Professor', 'Emeritus Professor', 'Engr', 'Barr', 'Barrister', 'Pharm', 'Arc',
  'Tpl', 'Surv', 'Sw', 'Nurse', 'Lect', 'Lecturer',
  // Courtesy
  'Mr', 'Mrs', 'Ms', 'Miss', 'Mx', 'Mister', 'Madam', 'Mdm', 'Sir', 'Dame',
  // Religious
  'Rev', 'Revd', 'Reverend', 'Very Rev', 'Rt Rev', 'Most Rev', 'Fr', 'Father', 'Sr', 'Sister',
  'Br', 'Bro', 'Brother', 'Pastor', 'Pst', 'Apostle', 'Bishop', 'Archbishop', 'Evang',
  'Evangelist', 'Deacon', 'Deaconess', 'Dcn', 'Ustaz', 'Ustadh', 'Rabbi',
  'Venerable', 'Ven', 'Prophet', 'Prophetess',
  // Traditional, civic and military
  'Chief', 'Alhaji', 'Alh', 'Alhaja', 'Hajia', 'Hajiya', 'Mallam', 'Malam', 'Hon',
  'Honourable', 'Honorable', 'HRH', 'HRM', 'Senator', 'Amb', 'Ambassador',
  'Comrade', 'Comr', 'Capt', 'Col', 'Gen', 'Lt', 'Sgt', 'Cdr', 'Cmdr', 'Brig', 'Maj Gen',
];

// Titles that need a trailing full stop to count, because without one they could be part of a name.
// (Sen, Imam, Sheikh and Haji are also surnames; Justice, Prince, Major, Elder and Lady are given names.)
const DOTTED_ONLY = ['Eng', 'Arch', 'Maj', 'Sis', 'Dn', 'Pr', 'Sen', 'Imam', 'Sheikh', 'Haji', 'HE'];

// Degrees and post-nominals that can safely be removed anywhere after the name.
const SAFE_POSTNOMINALS = [
  'PhD', 'Ph D', 'DPhil', 'D Phil', 'MPhil', 'M Phil', 'EdD', 'Ed D', 'DSc', 'D Sc', 'DLitt',
  'PharmD', 'Pharm D', 'DBA', 'MBBS', 'MBChB', 'MSc', 'M Sc', 'BSc', 'B Sc', 'MEd', 'M Ed',
  'BEd', 'B Ed', 'MBA', 'MPA', 'MPH', 'MSW', 'BSW', 'LLB', 'LL B', 'LLM', 'LL M', 'BTech',
  'B Tech', 'MTech', 'M Tech', 'BEng', 'B Eng', 'MEng', 'M Eng', 'HND', 'OND', 'PGD', 'PGDE',
  'Esq', 'FWACS', 'FWACP', 'FMCPH', 'FMCP', 'FRCS', 'FRCP', 'FNIM', 'MNIM', 'FCA', 'ACA',
  'ACCA', 'FCCA', 'CPA', 'CNA', 'FCIB', 'FNSE', 'MNSE', 'FCIPM', 'MCIPM', 'mni', 'RSW',
  'FNASW', 'MNASW', 'FHEA', 'SFHEA',
];

// Bare trailing degrees (no comma or brackets) are removed only when they cannot be initials.
const SAFE_TRAILING = [
  'PhD', 'Ph D', 'DPhil', 'MPhil', 'EdD', 'DSc', 'PharmD', 'MSc', 'BSc', 'MEd', 'BEd', 'Esq', 'mni',
  'MBBS', 'LLB', 'LLM', 'MBA', 'MPH', 'MSW', 'FWACS', 'FMCPH', 'FNIM', 'MNIM', 'FNSE', 'MNSE',
];

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Case-insensitive letters without the regex "i" flag: "Dr" -> "[Dd][Rr]".
const anyCase = (s: string) =>
  escapeRe(s).replace(/[A-Za-z]/g, (c) => `[${c.toUpperCase()}${c.toLowerCase()}]`);

// Degrees written in mixed case ("PhD", "MSc") match in any case ("PHD", "Msc").
// All-capital ones ("MBA", "LLB") must be capitals, so names such as "Mba" are safe.
const degreePart = (part: string) => (/[a-z]/.test(part) ? anyCase(part) : escapeRe(part));

// "Ph D" matches "PhD", "Ph.D", "Ph. D.", "Ph.D." and so on.
const degreePattern = (t: string) => t.split(' ').map(degreePart).join('\\.?\\s*') + '\\.?';

const byLength = (list: string[]) => [...list].sort((a, b) => b.length - a.length);

const PREFIX_ALT = [
  ...byLength(PREFIX_TITLES).map((t) => t.split(' ').map(anyCase).join('\\.?\\s+') + '\\.?'),
  ...DOTTED_ONLY.map((t) => anyCase(t) + '\\.'),
].join('|');

// A title must be followed by a space, a bracket or the end, or end in a full stop
// directly before a capital ("Dr.Ade"). This keeps names such as "Drake" or "Miss." safe.
const PREFIX_END = '(?:(?<=\\.)(?=[A-Z\\u00C0-\\u00DE])|(?=[\\s(]|$))';

// A prefix, or a bracketed one, at the start: "Dr. ", "(Mrs.) ", "Rev. Sr. ".
const LEADING_PREFIX_RE = new RegExp(`^(?:(?:${PREFIX_ALT})${PREFIX_END}\\s*|\\((?:${PREFIX_ALT})\\)\\s*)`);
const POSTNOMINAL_ALT = byLength(SAFE_POSTNOMINALS).map(degreePattern).join('|');
const POST_TOKEN = `(?:${POSTNOMINAL_ALT})`;
// Brackets holding only titles or degrees: "(PhD)", "(Ph.D, FNIM)", "(Mrs)".
const BRACKET_ITEM = `(?:${POSTNOMINAL_ALT}|${PREFIX_ALT})`;
const BRACKET_RE = new RegExp(`\\s*\\(\\s*${BRACKET_ITEM}(?:\\s*[,;/&]\\s*${BRACKET_ITEM})*\\s*\\)`, 'g');
// Comma-separated run of degrees: ", PhD", ", Ph.D., FCA" (followed by another comma or the end).
const COMMA_POST_RE = new RegExp(`,\\s*${POST_TOKEN}(?:\\s*[,;]?\\s*${POST_TOKEN})*(?=\\s*(?:,|$))`, 'g');
// Bare trailing degree: "Adeoti A. B. PhD".
const TRAILING_RE = new RegExp(`\\s+(?:${byLength(SAFE_TRAILING).map(degreePattern).join('|')})$`);

const tidy = (s: string) =>
  s
    .replace(/\s+/g, ' ')
    .replace(/\s+,/g, ',')
    .replace(/,{2,}/g, ',')
    .replace(/^[\s,;.]+|[\s,;]+$/g, '')
    .trim();

const hasLetters = (s: string) => /[A-Za-z\u00C0-\uFFFF]/.test(s);

const stripLeading = (s: string) => {
  let out = s;
  for (let i = 0; i < 6; i += 1) {
    const next = out.replace(LEADING_PREFIX_RE, '');
    if (next === out) break;
    out = next;
  }
  return out;
};

/**
 * Returns the author's name without honorifics or degrees.
 * "Dr. Mackintosh, Chinyere Linda (Ph.D)" -> "Mackintosh, Chinyere Linda"
 * "PROFESSOR CHINWE NWANNA" -> "CHINWE NWANNA"
 */
function cleanAuthorName(name: unknown): string {
  if (name === null || name === undefined) return '';
  const original = String(name).replace(/\s+/g, ' ').trim();
  if (!original) return '';

  let s = original.replace(BRACKET_RE, '');
  for (let i = 0; i < 3; i += 1) {
    const before = s;
    s = s.replace(COMMA_POST_RE, '');
    s = tidy(s).replace(TRAILING_RE, '');
    if (s === before) break;
  }
  // Titles at the start of the name, and after a comma ("Surname, Dr. Given" or a trailing ", Dr").
  // A part that is only a title is dropped, except the first part, which may be a surname such as "Bishop".
  s = s
    .split(',')
    .map((part: string, i: number) => {
      const cleaned = stripLeading(part.trim());
      if (hasLetters(cleaned)) return cleaned;
      return i === 0 ? part.trim() : '';
    })
    .filter(Boolean)
    .join(', ');
  s = tidy(s).replace(TRAILING_RE, '');
  s = tidy(s);

  return hasLetters(s) ? s : original;
}

const cleanDegreeAndTitles = (name: unknown): string => cleanAuthorName(name);
// ---- End of author name cleaning.

/**
 * Cleans titles for Google Scholar: unescapes HTML entities, normalizes spacing,
 * and fixes ALL-CAPS titles.
 */
const cleanTitleForScholar = (title: unknown): string => {
  if (!title) return '';
  let cleaned = String(title)
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

  // If title is ALL CAPS, convert to title case
  const letters = cleaned.replace(/[^a-zA-Z]/g, '');
  if (letters.length > 5 && letters === letters.toUpperCase()) {
    cleaned = cleaned
      .toLowerCase()
      .split(' ')
      .map((w) => (w.length > 0 ? w.charAt(0).toUpperCase() + w.slice(1) : ''))
      .join(' ');
  }

  return cleaned;
};

/**
 * Formats author names into Highwire Press standard: "LastName, FirstName"
 * Strips titles and ensures zero trailing commas.
 */
interface FormattedAuthor {
  formattedName: string;
  affiliation: string;
}

const formatAuthorsForScholar = (rawAuthors: unknown): FormattedAuthor[] => {
  if (!rawAuthors) return [];
  const authorsList = Array.isArray(rawAuthors) ? rawAuthors : [rawAuthors];

  return authorsList
    .map((author: any) => {
      let rawName = '';
      let affiliation = '';

      if (typeof author === 'string') {
        rawName = author;
      } else if (typeof author === 'object' && author !== null) {
        affiliation = String(author.affiliation ?? author.institution ?? '').trim();
        const firstName = String(author.firstName ?? author.first_name ?? author.given ?? '').trim();
        const lastName = String(author.lastName ?? author.last_name ?? author.family ?? author.surname ?? '').trim();

        if (firstName && lastName) {
          rawName = `${lastName}, ${firstName}`;
        } else if (lastName && !firstName) {
          rawName = lastName;
        } else if (author.name) {
          rawName = String(author.name).trim();
        }
      }

      let cleaned = cleanDegreeAndTitles(rawName);
      if (!cleaned) return null;

      let formattedName = cleaned;
      if (cleaned.includes(',')) {
        const parts = cleaned.split(',').map((p) => p.trim()).filter(Boolean);
        formattedName = parts.join(', ');
      } else {
        const parts = cleaned.split(/\s+/).filter(Boolean);
        if (parts.length >= 2) {
          const last = parts[parts.length - 1];
          const firstRest = parts.slice(0, -1).join(' ');
          formattedName = `${last}, ${firstRest}`;
        }
      }

      // Guard against trailing commas
      formattedName = formattedName.replace(/[,\s]+$/, '').trim();

      return {
        formattedName,
        affiliation,
      };
    })
    .filter((a): a is FormattedAuthor => a !== null && a.formattedName.length > 0);
};

const formatScholarDate = (value: unknown): string => {
  if (!value) return '';
  const d = new Date(value as string);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
};

const hasValidPdf = (article: any): boolean => {
  if (!article) return false;
  if (Array.isArray(article.file_versions) && article.file_versions.length > 0) {
    const publishedPdf = article.file_versions.find(
      (f: any) =>
        !f.is_archived &&
        (f.file_type === 'application/pdf' || String(f.file_url || '').toLowerCase().includes('.pdf')),
    );
    if (publishedPdf?.file_url) return true;
  }
  const raw = String(article.manuscript_file_url || '');
  return raw.toLowerCase().includes('.pdf');
};

const extractDoiFromSlug = (slug: string): string | null => {
  const parts = slug.split('+');
  if (parts.length < 2) return null;
  const potentialDoi = parts.slice(1).join('+');
  if (/^10\.\d{4,}/.test(potentialDoi)) {
    return potentialDoi.replace('-', '/');
  }
  return null;
};

const fetchArticle = async (slug: string) => {
  const doi = extractDoiFromSlug(slug);

  let found: any = null;

  // 1. Try finding by DOI query
  if (doi) {
    try {
      const res = await fetch(`${API_URL}/api/articles?doi=${encodeURIComponent(doi)}`);
      const body = await res.json();
      if (body?.success && Array.isArray(body.data) && body.data.length > 0) {
        found = body.data[0];
      }
    } catch {}
  }

  // 2. Try UUID in slug
  if (!found) {
    const uuidMatch = slug.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
    if (uuidMatch) {
      try {
        const res = await fetch(`${API_URL}/api/articles/${uuidMatch[1]}`);
        const body = await res.json();
        if (body?.success && body.data) found = body.data;
      } catch {}
    }
  }

  // 3. Fallback: Search all published articles if DOI or slug didn't match immediately
  if (!found) {
    try {
      const res = await fetch(`${API_URL}/api/articles?status=published`);
      const body = await res.json();
      if (body?.success && Array.isArray(body.data)) {
        found = body.data.find((a: any) => {
          if (doi && (a.crossrefDoi === doi || a.doi === doi)) return true;
          if (a.id && slug.includes(a.id)) return true;
          const cleanSlugTitle = slug.split('+')[0];
          const articleTitleSlug = String(a.title ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
          return cleanSlugTitle === articleTitleSlug;
        });
      }
    } catch {}
  }

  // If found but missing file_versions, fetch full article detail
  if (found && !found.file_versions && found.id) {
    try {
      const detailRes = await fetch(`${API_URL}/api/articles/${found.id}`);
      const detailBody = await detailRes.json();
      if (detailBody?.success && detailBody.data) return detailBody.data;
    } catch {}
  }

  return found;
};

// Must stay in sync with buildArticleSlug in src/lib/articleSlug.ts and api/sitemap.ts
const buildArticleSlug = (article: any) => {
  const titleSlug = String(article.title ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const activeDoi = article.crossrefDoi || article.doi;
  return activeDoi ? `${titleSlug}+${activeDoi.replace(/\//g, '-')}` : article.id;
};

const buildMetaTags = (article: any) => {
  // Canonical comes from the article data, not the requested slug, so variant
  // URLs (UUID, old title slugs) all point at the single sitemap URL.
  const canonical = `${SITE_URL}/article/${buildArticleSlug(article)}`;
  const cleanTitle = cleanTitleForScholar(article.title);
  const authors = formatAuthorsForScholar(article.authors);
  const doi = article.crossrefDoi || article.doi;
  const pubDate = formatScholarDate(article.publication_date ?? article.created_at);
  const abstract = String(article.abstract ?? '').replace(/\s+/g, ' ').trim();
  const pdfAvailable = hasValidPdf(article);
  const sameDomainPdfUrl = pdfAvailable ? `${SITE_URL}/api/pdf/${article.id}.pdf` : null;

  const tags: string[] = [
    `<title>${esc(cleanTitle)} - IJSDS</title>`,
    `<link rel="canonical" href="${esc(canonical)}">`,
    `<meta name="description" content="${esc(abstract.slice(0, 160))}">`,

    // Highwire Press / Google Scholar standard tags
    `<meta name="citation_title" content="${esc(cleanTitle)}">`,
    `<meta name="citation_journal_title" content="${esc(JOURNAL_TITLE)}">`,
    `<meta name="citation_journal_abbrev" content="IJSDS">`,
    `<meta name="citation_issn" content="3115-6932">`,
    `<meta name="citation_issn" content="3115-6940">`,
    `<meta name="citation_publisher" content="${esc(PUBLISHER)}">`,
    `<meta name="citation_language" content="en">`,
    `<meta name="citation_abstract_html_url" content="${esc(canonical)}">`,
  ];

  if (pubDate) tags.push(`<meta name="citation_publication_date" content="${esc(pubDate)}">`);

  for (const a of authors) {
    tags.push(`<meta name="citation_author" content="${esc(a.formattedName)}">`);
    if (a.affiliation) {
      tags.push(`<meta name="citation_author_institution" content="${esc(a.affiliation)}">`);
    }
  }

  if (doi) tags.push(`<meta name="citation_doi" content="${esc(doi)}">`);
  if (article.volume) tags.push(`<meta name="citation_volume" content="${esc(article.volume)}">`);
  if (article.issue) tags.push(`<meta name="citation_issue" content="${esc(article.issue)}">`);
  if (article.page_start) tags.push(`<meta name="citation_firstpage" content="${esc(article.page_start)}">`);
  if (article.page_end) tags.push(`<meta name="citation_lastpage" content="${esc(article.page_end)}">`);
  if (sameDomainPdfUrl) tags.push(`<meta name="citation_pdf_url" content="${esc(sameDomainPdfUrl)}">`);

  // Dublin Core
  tags.push(
    `<meta name="DC.title" content="${esc(cleanTitle)}">`,
    `<meta name="DC.creator" content="${esc(authors.map((a) => a.formattedName).join('; '))}">`,
    `<meta name="DC.publisher" content="${esc(PUBLISHER)}">`,
    `<meta name="DC.type" content="Text">`,
    `<meta name="DC.language" content="en">`,
    `<meta name="DC.rights" content="Creative Commons Attribution 4.0 International">`,
    `<meta name="DC.rights.uri" content="https://creativecommons.org/licenses/by/4.0/">`,
    `<meta name="DC.rights.holder" content="The Author(s)">`,
  );

  if (pubDate) tags.push(`<meta name="DC.date" content="${esc(pubDate)}">`);
  if (doi) tags.push(`<meta name="DC.identifier" content="https://doi.org/${esc(doi)}">`);

  return tags.join('\n    ');
};

/**
 * Visible article content placed inside #root. Google Scholar does not run
 * JavaScript and requires the title, authors and full abstract to be visible in
 * the HTML body (meta tags alone are not enough). React's createRoot().render()
 * replaces this markup on load, so browsers still get the normal SPA page.
 */
const buildBodyHtml = (article: any) => {
  const cleanTitle = cleanTitleForScholar(article.title);
  const authors = formatAuthorsForScholar(article.authors);
  const doi = article.crossrefDoi || article.doi;
  const pubDate = formatScholarDate(article.publication_date ?? article.created_at);
  const abstract = String(article.abstract ?? '').replace(/\s+/g, ' ').trim();
  const keywords = Array.isArray(article.keywords) ? article.keywords.filter(Boolean) : [];
  const pdfUrl = hasValidPdf(article) ? `${SITE_URL}/api/pdf/${article.id}.pdf` : null;

  // "Last, First" -> "First Last" for human-readable display
  const displayName = (formatted: string) => {
    const [last, ...rest] = formatted.split(',').map((p) => p.trim());
    return rest.length ? `${rest.join(' ')} ${last}` : last;
  };

  const citation = [
    JOURNAL_TITLE,
    article.volume ? `Vol. ${article.volume}` : '',
    article.issue ? `No. ${article.issue}` : '',
    pubDate ? pubDate.slice(0, 4) : '',
  ].filter(Boolean).join(', ');

  const authorsHtml = authors
    .map((a) => `${esc(displayName(a.formattedName))}${a.affiliation ? ` <small>(${esc(a.affiliation)})</small>` : ''}`)
    .join(', ');

  return [
    '<article class="scholar-ssr">',
    `<h1>${esc(cleanTitle)}</h1>`,
    authorsHtml && `<p class="authors">${authorsHtml}</p>`,
    `<p class="citation">${esc(citation)}</p>`,
    pubDate && `<p>Published: ${esc(pubDate)}</p>`,
    doi && `<p>DOI: <a href="https://doi.org/${esc(doi)}">https://doi.org/${esc(doi)}</a></p>`,
    abstract && `<h2>Abstract</h2><p class="abstract">${esc(abstract)}</p>`,
    keywords.length > 0 && `<p>Keywords: ${esc(keywords.join(', '))}</p>`,
    pdfUrl && `<p><a href="${esc(pdfUrl)}">Download full text (PDF)</a></p>`,
    '</article>',
  ].filter(Boolean).join('\n      ');
};

export default async function handler(req: any, res: any) {
  const slug = String(req.query?.slug ?? '').replace(/ /g, '+');

  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const shellUrl = `https://${host}/index.html`;

  try {
    const shellRes = await fetch(shellUrl);
    let html = await shellRes.text();

    const article = await fetchArticle(slug);

    if (article) {
      // Drop any static <title> from index.html
      html = html.replace(/<title>.*?<\/title>/i, '');
      // Drop default homepage canonical from index.html
      html = html.replace(/<link\s+rel=["']canonical["'][^>]*>/i, '');
      // Drop the home page's crawler summary (see src/lib/journalPages.ts) so it isn't read as part of the article
      html = html.replace(/<noscript><article class="ssr-summary">[\s\S]*?<\/noscript>/i, '');
      // Inject accurate SSR meta tags
      html = html.replace('</head>', `    ${buildMetaTags(article)}\n  </head>`);
      // Visible title/authors/abstract for non-JS crawlers (replaced by React on load)
      html = html.replace(/<div id=["']root["']>/i, (m) => `${m}\n      ${buildBodyHtml(article)}`);
      res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
    } else {
      res.setHeader('Cache-Control', 'no-store');
    }

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(200).send(html);
  } catch (error) {
    console.error('[api/article] failed to render', slug, error);
    res.setHeader('Location', `${SITE_URL}/articles`);
    return res.status(302).end();
  }
}
