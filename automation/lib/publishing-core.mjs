import matter from 'gray-matter';

export const SLUG_REGEX = /^[a-z0-9-]+$/;
export const CONFIRMATION_MARKER = '[تحتاج تأكيد]';
const RAW_HTML_TAG_REGEX = /<\/?[a-zA-Z][a-zA-Z0-9-]*(?:\s[^<>]*?)?>/;
const MARKDOWN_LINK_REGEX = /\[[^\]]+\]\(([^)\s]+)\)/g;

export const DEFAULT_ALLOWED_INTERNAL_PATHS = [
  '/ar',
  '/ar/blog',
  '/ar/hpl-bathroom-partitions-ksa',
  '/ar/hpl-lockers-ksa',
  '/ar/hpl-shower-cubicles-ksa',
  '/ar/phenolic-compact-laminate-ksa',
  '/ar/hpl-prices-saudi-arabia-2026',
  '/ar/what-is-hpl-compact-phenolic-guide',
  '/ar/hpl-vs-mdf-vs-marble-comparison-ksa',
  '/ar/hpl-exterior-cladding-wall-lining-ksa',
  '/ar/hpl-technical-specifications-submittals-ksa',
  '/ar/hpl-vs-mdf-comparison-ksa',
  '/ar/hpl-cleaning-maintenance-guide-ksa',
  '/ar/difference-between-formica-and-hpl-phenolic',
  '/ar/hpl-partitions-schools-ksa',
  '/ar/hpl-lockers-gyms-ksa',
  '/ar/hpl-partitions-malls-ksa',
  '/ar/hpl-partitions-hospitals-ksa',
  '/ar/hpl-partitions-offices-ksa',
  '/ar/hpl-partitions-mosques-ksa',
  '/ar/blog/hpl-vs-mdf-vs-pvc',
  '/ar/blog/hpl-lockers-gyms-ksa',
  '/ar/blog/why-full-height-hpl-partitions',
  '/ar/blog/hpl-vs-ceramic-tiles-wall-cladding',
  '/ar/blog/how-to-choose-hpl-partition-hardware',
  '/ar/blog/antibacterial-hpl-healthcare-facilities',
];

function stripCode(markdown) {
  return markdown
    .replace(/```[\s\S]*?```/g, '')
    .replace(/~~~[\s\S]*?~~~/g, '')
    .replace(/`[^`\n]+`/g, '');
}

export function normalizeMarkdownBody(text) {
  return String(text || '').replace(/\r\n/g, '\n').trim();
}

export function validateApprovedRow(row, allowedInternalPaths = DEFAULT_ALLOWED_INTERNAL_PATHS) {
  if (!row || typeof row !== 'object') {
    return { valid: false, error: 'Row data is missing or invalid.' };
  }

  if (String(row.status || '').trim() !== 'approved') {
    return {
      valid: false,
      error: `Refusing to publish: status must be "approved" (got "${String(row.status || '')}").`,
    };
  }

  const requiredFields = ['id', 'keyword', 'slug', 'draft_title', 'description', 'body'];
  for (const field of requiredFields) {
    if (typeof row[field] !== 'string' || row[field].trim().length === 0) {
      return { valid: false, error: `Missing required field "${field}".` };
    }
  }

  const slug = row.slug.trim();
  if (!SLUG_REGEX.test(slug)) {
    return { valid: false, error: `Invalid slug "${slug}". Must match ${SLUG_REGEX}.` };
  }

  const title = row.draft_title.trim();
  const description = row.description.trim();
  const keyword = row.keyword.trim();
  const body = normalizeMarkdownBody(row.body);

  for (const [label, value] of [
    ['draft_title', title],
    ['description', description],
    ['body', body],
  ]) {
    if (value.includes(CONFIRMATION_MARKER)) {
      return {
        valid: false,
        error: `Publishing blocked: unresolved marker "${CONFIRMATION_MARKER}" found in ${label}.`,
      };
    }
  }

  const bodyWithoutCode = stripCode(body);
  const htmlMatch = bodyWithoutCode.match(RAW_HTML_TAG_REGEX);
  if (htmlMatch) {
    return {
      valid: false,
      error: `Raw HTML tag "${htmlMatch[0]}" is not allowed in article body.`,
    };
  }

  const allowedSet = new Set(allowedInternalPaths);
  const linkMatches = [...bodyWithoutCode.matchAll(MARKDOWN_LINK_REGEX)];
  for (const match of linkMatches) {
    const rawHref = match[1].trim();
    if (rawHref.startsWith('/ar') || rawHref.startsWith('/en')) {
      const cleanPath = rawHref.split('#')[0].split('?')[0].replace(/\/$/, '') || '/';
      if (!allowedSet.has(cleanPath)) {
        return {
          valid: false,
          error: `Unverified internal link "${rawHref}" is not in allowedInternalPaths.`,
        };
      }
    }
  }

  return {
    valid: true,
    normalized: {
      id: row.id.trim(),
      slug,
      title,
      description,
      keyword,
      body,
      image: typeof row.image === 'string' && row.image.trim() ? row.image.trim() : null,
      date:
        typeof row.date === 'string' && row.date.trim() && !Number.isNaN(Date.parse(row.date.trim()))
          ? row.date.trim()
          : new Date().toISOString(),
    },
  };
}

export function buildApprovedArticleMarkdown(normalizedRow) {
  const lines = [
    '---',
    `title: ${JSON.stringify(normalizedRow.title)}`,
    `description: ${JSON.stringify(normalizedRow.description)}`,
    `date: ${JSON.stringify(normalizedRow.date)}`,
    `keyword: ${JSON.stringify(normalizedRow.keyword)}`,
  ];

  if (normalizedRow.image) {
    lines.push(`image: ${JSON.stringify(normalizedRow.image)}`);
  }

  lines.push('---', '', normalizeMarkdownBody(normalizedRow.body), '');
  return lines.join('\n');
}

export function decideGitHubPublishAction({ existingStatusCode, existingBase64Content, row }) {
  const validation = validateApprovedRow(row);
  if (!validation.valid) {
    return { action: 'fail', error: validation.error };
  }

  const { normalized } = validation;
  const markdown = buildApprovedArticleMarkdown(normalized);

  if (existingStatusCode === 404) {
    return {
      action: 'commit',
      path: `content/blog/ar/${normalized.slug}.md`,
      markdown,
      base64Content: Buffer.from(markdown, 'utf8').toString('base64'),
    };
  }

  if (existingStatusCode === 200) {
    let existingRaw;
    try {
      const cleanedB64 = String(existingBase64Content || '').replace(/\s+/g, '');
      existingRaw = Buffer.from(cleanedB64, 'base64').toString('utf8');
    } catch (err) {
      return {
        action: 'fail',
        error: `Failed to decode existing GitHub file for slug "${normalized.slug}": ${err.message}`,
      };
    }

    let existingParsed;
    try {
      existingParsed = matter(existingRaw);
    } catch (err) {
      return {
        action: 'fail',
        error: `Duplicate slug "${normalized.slug}": existing file has unparseable front matter (${err.message}). Refusing to overwrite.`,
      };
    }

    const existingTitle = String(existingParsed.data?.title || '').trim();
    const existingDescription = String(existingParsed.data?.description || '').trim();
    const existingKeyword = String(existingParsed.data?.keyword || '').trim();
    const existingBody = normalizeMarkdownBody(existingParsed.content);

    // Compare content fields while ignoring date timestamp drift across retries.
    const isSameArticle =
      existingTitle === normalized.title &&
      existingDescription === normalized.description &&
      existingKeyword === normalized.keyword &&
      existingBody === normalized.body;

    if (isSameArticle) {
      return {
        action: 'skip_commit',
        path: `content/blog/ar/${normalized.slug}.md`,
        reason: 'Existing file matches this row; skipping commit and continuing to live URL verification.',
      };
    }

    return {
      action: 'fail',
      error: `Duplicate slug: content/blog/ar/${normalized.slug}.md already exists with different content. Refusing to overwrite.`,
    };
  }

  return {
    action: 'fail',
    error: `Unexpected GitHub API status (${String(existingStatusCode)}) while checking slug "${normalized.slug}".`,
  };
}
