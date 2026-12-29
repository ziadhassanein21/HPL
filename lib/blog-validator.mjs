import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';

export const SUPPORTED_LOCALES = ['ar', 'en'];
export const SLUG_REGEX = /^[a-z0-9-]+$/;
export const CONFIRMATION_MARKER = '[تحتاج تأكيد]';

const DEFAULT_CATEGORIES = {
  ar: 'أنظمة HPL',
  en: 'HPL Systems',
};

const RAW_HTML_TAG_REGEX = /<\/?[a-zA-Z][a-zA-Z0-9-]*(?:\s[^<>]*?)?>/;

function normalizeDateField(value, fieldName, filePath) {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw new Error(`${filePath}: "${fieldName}" is not a valid date.`);
    }
    return value.toISOString();
  }

  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`${filePath}: required field "${fieldName}" must be a non-empty date string.`);
  }

  const trimmed = value.trim();
  const parsed = Date.parse(trimmed);
  if (Number.isNaN(parsed)) {
    throw new Error(`${filePath}: "${fieldName}" value "${trimmed}" is not a valid date.`);
  }

  return trimmed;
}

function assertNonEmptyString(value, fieldName, filePath) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`${filePath}: required field "${fieldName}" must be a non-empty string.`);
  }
  return value.trim();
}

function stripCodeFromMarkdown(markdown) {
  // Remove fenced code blocks (backticks or tildes) and inline code spans before scanning for raw HTML.
  return markdown
    .replace(/```[\s\S]*?```/g, '')
    .replace(/~~~[\s\S]*?~~~/g, '')
    .replace(/`[^`\n]+`/g, '');
}

function computeReadTime(markdown) {
  const plainText = markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#*_>`~|\-\[\]()]/g, ' ')
    .trim();
  const words = plainText ? plainText.split(/\s+/).length : 0;
  return Math.max(1, Math.round(words / 180));
}

function validateImageField(image, filePath, publicRoot) {
  if (image === undefined || image === null) {
    return null;
  }

  if (typeof image !== 'string' || image.trim().length === 0) {
    throw new Error(`${filePath}: optional field "image" must be a non-empty string when provided.`);
  }

  const trimmed = image.trim();
  if (trimmed.startsWith('/')) {
    const cleanRelPath = trimmed.split('?')[0].split('#')[0].replace(/^\/+/, '');
    const resolvedPath = path.join(publicRoot, cleanRelPath);
    if (!fs.existsSync(resolvedPath)) {
      throw new Error(`${filePath}: image file "${trimmed}" does not exist at "${resolvedPath}".`);
    }
  }

  return trimmed;
}

function validateRelatedSlugs(relatedSlugs, filePath) {
  if (relatedSlugs === undefined || relatedSlugs === null) {
    return [];
  }
  if (!Array.isArray(relatedSlugs)) {
    throw new Error(`${filePath}: "relatedSlugs" must be an array of slug strings.`);
  }
  return relatedSlugs.map((item, idx) => {
    if (typeof item !== 'string' || !SLUG_REGEX.test(item)) {
      throw new Error(`${filePath}: "relatedSlugs[${idx}]" ("${String(item)}") must match ${SLUG_REGEX}.`);
    }
    return item;
  });
}

function validateFaq(faq, filePath) {
  if (faq === undefined || faq === null) {
    return [];
  }
  if (!Array.isArray(faq)) {
    throw new Error(`${filePath}: "faq" must be an array of { q, a } objects.`);
  }
  return faq.map((item, idx) => {
    if (!item || typeof item !== 'object') {
      throw new Error(`${filePath}: "faq[${idx}]" must be an object with "q" and "a".`);
    }
    return {
      q: assertNonEmptyString(item.q, `faq[${idx}].q`, filePath),
      a: assertNonEmptyString(item.a, `faq[${idx}].a`, filePath),
    };
  });
}

function validateLocaleDirectory(lang, contentRoot, publicRoot) {
  const localeDir = path.join(contentRoot, lang);
  if (!fs.existsSync(localeDir)) {
    if (lang === 'ar') {
      throw new Error(`Required blog directory does not exist: "${localeDir}".`);
    }
    return [];
  }

  const entries = fs.readdirSync(localeDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  const seenSlugs = new Set();
  const posts = [];

  for (const entry of entries) {
    const filePath = path.join(localeDir, entry.name);
    if (!entry.isFile() || !entry.name.endsWith('.md')) {
      throw new Error(`${filePath}: only Markdown (.md) files are allowed inside "${localeDir}".`);
    }

    const slug = entry.name.slice(0, -3);
    if (!SLUG_REGEX.test(slug)) {
      throw new Error(`${filePath}: invalid slug "${slug}". Filename must match ${SLUG_REGEX}.`);
    }

    if (seenSlugs.has(slug)) {
      throw new Error(`${filePath}: duplicate slug "${slug}" detected in locale "${lang}".`);
    }
    seenSlugs.add(slug);

    const raw = fs.readFileSync(filePath, 'utf8');
    if (raw.includes(CONFIRMATION_MARKER)) {
      throw new Error(`${filePath}: unresolved marker "${CONFIRMATION_MARKER}" must be resolved before publishing/building.`);
    }

    let parsed;
    try {
      parsed = matter(raw);
    } catch (err) {
      throw new Error(`${filePath}: invalid YAML front matter — ${err.message}`);
    }

    const { data, content } = parsed;
    if (!data || typeof data !== 'object') {
      throw new Error(`${filePath}: front matter must be a YAML mapping.`);
    }

    if (data.slug !== undefined && data.slug !== slug) {
      throw new Error(`${filePath}: front matter slug "${String(data.slug)}" must match filename slug "${slug}".`);
    }

    const title = assertNonEmptyString(data.title, 'title', filePath);
    const description = assertNonEmptyString(data.description, 'description', filePath);
    const date = normalizeDateField(data.date, 'date', filePath);
    const updatedAt =
      data.updatedAt !== undefined && data.updatedAt !== null
        ? normalizeDateField(data.updatedAt, 'updatedAt', filePath)
        : date;
    const keyword = assertNonEmptyString(data.keyword, 'keyword', filePath);
    const image = validateImageField(data.image, filePath, publicRoot);

    let category = DEFAULT_CATEGORIES[lang] || 'HPL Systems';
    if (data.category !== undefined && data.category !== null) {
      category = assertNonEmptyString(data.category, 'category', filePath);
    }

    const body = content.trim();
    if (!body) {
      throw new Error(`${filePath}: Markdown article body must not be empty.`);
    }

    const contentWithoutCode = stripCodeFromMarkdown(body);
    const htmlMatch = contentWithoutCode.match(RAW_HTML_TAG_REGEX);
    if (htmlMatch) {
      throw new Error(`${filePath}: raw HTML tag "${htmlMatch[0]}" is not allowed in Markdown articles.`);
    }

    let readTime;
    if (data.readTime !== undefined && data.readTime !== null) {
      if (!Number.isInteger(data.readTime) || data.readTime <= 0) {
        throw new Error(`${filePath}: optional field "readTime" must be a positive integer.`);
      }
      readTime = data.readTime;
    } else {
      readTime = computeReadTime(body);
    }

    let featured = false;
    if (data.featured !== undefined && data.featured !== null) {
      if (typeof data.featured !== 'boolean') {
        throw new Error(`${filePath}: optional field "featured" must be a boolean.`);
      }
      featured = data.featured;
    }

    const relatedSlugs = validateRelatedSlugs(data.relatedSlugs, filePath);
    const faq = validateFaq(data.faq, filePath);

    posts.push({
      lang,
      slug,
      title,
      description,
      date,
      updatedAt,
      image,
      keyword,
      category,
      readTime,
      featured,
      relatedSlugs,
      faq,
      content: body,
    });
  }

  return posts.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

export function loadAndValidateAllBlogPosts(options = {}) {
  const contentRoot = options.contentRoot || path.join(process.cwd(), 'content', 'blog');
  const publicRoot = options.publicRoot || path.join(process.cwd(), 'public');

  const result = {};
  for (const lang of SUPPORTED_LOCALES) {
    result[lang] = validateLocaleDirectory(lang, contentRoot, publicRoot);
  }
  return result;
}
