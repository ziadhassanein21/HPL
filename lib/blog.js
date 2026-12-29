import 'server-only';
import { siteConfig } from './site';
import { loadAndValidateAllBlogPosts, SLUG_REGEX, SUPPORTED_LOCALES } from './blog-validator.mjs';

let cachedPostsByLocale = null;

function getPostsByLocale() {
  if (process.env.NODE_ENV !== 'development' && cachedPostsByLocale) {
    return cachedPostsByLocale;
  }

  const rawByLocale = loadAndValidateAllBlogPosts();
  const normalized = {};

  for (const lang of SUPPORTED_LOCALES) {
    normalized[lang] = (rawByLocale[lang] || []).map((post) => ({
      ...post,
      image: post.image || siteConfig.ogImage,
    }));
  }

  if (process.env.NODE_ENV !== 'development') {
    cachedPostsByLocale = normalized;
  }

  return normalized;
}

export function getBlogPosts(lang = 'ar') {
  if (!SUPPORTED_LOCALES.includes(lang)) {
    return [];
  }
  const byLocale = getPostsByLocale();
  return byLocale[lang] || [];
}

export function getBlogPostBySlug(lang, slug) {
  if (!SUPPORTED_LOCALES.includes(lang) || typeof slug !== 'string' || !SLUG_REGEX.test(slug)) {
    return null;
  }
  const posts = getBlogPosts(lang);
  return posts.find((post) => post.slug === slug) || null;
}

export function getAvailableBlogLocales(slug) {
  if (typeof slug !== 'string' || !SLUG_REGEX.test(slug)) {
    return [];
  }
  return SUPPORTED_LOCALES.filter((lang) => Boolean(getBlogPostBySlug(lang, slug)));
}

export function getAllBlogStaticParams() {
  const params = [];
  for (const lang of SUPPORTED_LOCALES) {
    for (const post of getBlogPosts(lang)) {
      params.push({ lang, slug: post.slug });
    }
  }
  return params;
}

export function getRelatedBlogPosts(lang, slug, relatedSlugs = []) {
  const posts = getBlogPosts(lang);
  const targetSlugs = new Set((relatedSlugs || []).filter((item) => item && item !== slug));

  if (targetSlugs.size === 0) {
    return posts.filter((post) => post.slug !== slug).slice(0, 3);
  }

  const matched = posts.filter((post) => post.slug !== slug && targetSlugs.has(post.slug));
  if (matched.length === 0) {
    return posts.filter((post) => post.slug !== slug).slice(0, 3);
  }

  return matched;
}
