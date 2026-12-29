import { getSeoPages } from '../lib/seo-pages';
import { getBlogPosts, getAvailableBlogLocales } from '../lib/blog';

const BASE_URL = 'https://hplksa.com';

export default function sitemap() {
  const now = new Date().toISOString();
  
  const pageEntries = ['ar', 'en'].flatMap((lang) =>
    getSeoPages(lang).map((page) => ({
      url: `${BASE_URL}/${lang}/${page.slug}`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: lang === 'ar' ? 0.9 : 0.8,
      alternates: {
        languages: {
          ar: `${BASE_URL}/ar/${page.slug}`,
          en: `${BASE_URL}/en/${page.slug}`,
        },
      },
    }))
  );

  const blogIndexEntries = ['ar', 'en'].map((lang) => ({
    url: `${BASE_URL}/${lang}/blog`,
    lastModified: now,
    changeFrequency: 'weekly',
    priority: 0.8,
    alternates: {
      languages: {
        ar: `${BASE_URL}/ar/blog`,
        en: `${BASE_URL}/en/blog`,
      },
    },
  }));

  const blogPostEntries = ['ar', 'en'].flatMap((lang) =>
    getBlogPosts(lang).map((post) => {
      const availableLocales = getAvailableBlogLocales(post.slug);
      const languages = {};
      for (const loc of availableLocales) {
        languages[loc] = `${BASE_URL}/${loc}/blog/${post.slug}`;
      }
      return {
        url: `${BASE_URL}/${lang}/blog/${post.slug}`,
        lastModified: post.updatedAt || post.date,
        changeFrequency: 'monthly',
        priority: 0.7,
        alternates: {
          languages,
        },
      };
    })
  );

  const blogEntries = [...blogIndexEntries, ...blogPostEntries];

  return [
    {
      url: `${BASE_URL}/ar`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 1.0,
      alternates: { languages: { ar: `${BASE_URL}/ar`, en: `${BASE_URL}/en` } }
    },
    {
      url: `${BASE_URL}/en`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 1.0,
      alternates: { languages: { ar: `${BASE_URL}/ar`, en: `${BASE_URL}/en` } }
    },
    ...blogEntries,
    ...pageEntries,
  ];
}
