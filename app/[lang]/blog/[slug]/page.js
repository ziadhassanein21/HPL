import { notFound } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { getSiteUrl, siteConfig } from '../../../../lib/site';
import BlogJsonLd from '../components/BlogJsonLd';
import {
  getAllBlogStaticParams,
  getAvailableBlogLocales,
  getBlogPostBySlug,
  getRelatedBlogPosts,
} from '../../../../lib/blog';
import SiteHeader from '../../components/SiteHeader';
import SiteFooter from '../../components/SiteFooter';
import { getDictionary } from '../../../../dictionaries';
import BlogMarkdown from '../components/BlogMarkdown';
import BlogWhatsAppCta from '../components/BlogWhatsAppCta';

export const dynamicParams = false;

export async function generateStaticParams() {
  return getAllBlogStaticParams();
}

export async function generateMetadata({ params }) {
  const { lang, slug } = await params;
  const post = getBlogPostBySlug(lang, slug);

  if (!post) {
    return {};
  }

  const url = `${getSiteUrl()}/${lang}/blog/${post.slug}`;
  const imageUrl = `${getSiteUrl()}${post.image || siteConfig.ogImage}`;
  const availableLocales = getAvailableBlogLocales(post.slug);
  const languages = {};
  for (const loc of availableLocales) {
    languages[loc] = `${getSiteUrl()}/${loc}/blog/${post.slug}`;
  }
  languages['x-default'] = availableLocales.includes('ar')
    ? `${getSiteUrl()}/ar/blog/${post.slug}`
    : url;

  return {
    title: post.title,
    description: post.description,
    keywords: [post.keyword],
    alternates: {
      canonical: url,
      languages,
    },
    openGraph: {
      title: post.title,
      description: post.description,
      url,
      siteName: siteConfig.name,
      locale: lang === 'ar' ? 'ar_SA' : 'en_US',
      type: 'article',
      publishedTime: post.date,
      modifiedTime: post.updatedAt || post.date,
      images: [{ url: imageUrl, width: 1200, height: 630, alt: post.title }],
    },
    twitter: {
      card: 'summary_large_image',
      title: post.title,
      description: post.description,
      images: [imageUrl],
    },
  };
}

export default async function BlogPost({ params }) {
  const { lang, slug } = await params;
  const dict = await getDictionary(lang);
  const post = getBlogPostBySlug(lang, slug);

  if (!post) {
    notFound();
  }

  const url = `${getSiteUrl()}/${lang}/blog/${post.slug}`;
  const availableLocales = getAvailableBlogLocales(post.slug);
  const targetLang = lang === 'ar' ? 'en' : 'ar';
  const langSwitchHref = availableLocales.includes(targetLang)
    ? `/${targetLang}/blog/${post.slug}`
    : `/${targetLang}/blog`;

  const relatedPosts = getRelatedBlogPosts(lang, post.slug, post.relatedSlugs || []).map((item) => ({
    slug: item.slug,
    title: item.title,
    description: item.description,
    image: item.image,
  }));
  const faqItems = post.faq || [];
  const dateModified = post.updatedAt || post.date;
  const categoryLabel = post.category || '';
  const imageUrl = `${getSiteUrl()}${post.image || siteConfig.ogImage}`;

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: lang === 'ar' ? 'الرئيسية' : 'Home', item: `${getSiteUrl()}/${lang}` },
      { '@type': 'ListItem', position: 2, name: lang === 'ar' ? 'المدونة' : 'Blog', item: `${getSiteUrl()}/${lang}/blog` },
      { '@type': 'ListItem', position: 3, name: post.title, item: url },
    ],
  };

  const articleSchema = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: post.title,
    description: post.description,
    inLanguage: lang,
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': url,
    },
    image: imageUrl,
    author: {
      '@type': 'Organization',
      name: siteConfig.name,
    },
    publisher: {
      '@type': 'Organization',
      name: siteConfig.name,
      logo: {
        '@type': 'ImageObject',
        url: `${getSiteUrl()}${siteConfig.logo}`,
      },
    },
    datePublished: post.date,
    dateModified,
    articleSection: categoryLabel,
    keywords: [post.keyword, categoryLabel, post.title].filter(Boolean),
  };

  const faqSchema = faqItems.length
    ? {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: faqItems.map((item) => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: { '@type': 'Answer', text: item.a },
        })),
      }
    : null;

  return (
    <>
      <SiteHeader dict={dict} lang={lang} langSwitchHref={langSwitchHref} />
      <main className="seo-page" style={{ paddingTop: '100px' }}>
        <div className="container">
          <Link href={`/${lang}/blog`} className="seo-back-link">
            <span>{lang === 'ar' ? '→' : '←'}</span> {lang === 'ar' ? 'العودة إلى المدونة' : 'Back to Blog'}
          </Link>

          <article className="seo-content-main blog-content-article" style={{ maxWidth: '850px', margin: '0 auto' }}>
            <div className="blog-hero-banner">
              <Image src={post.image} alt={post.title} fill priority sizes="(max-width: 1024px) 100vw, 850px" />
              <div className="blog-hero-overlay">
                <div className="blog-article-meta">
                  <span className="blog-meta-date">
                    {new Date(post.date).toLocaleDateString(lang === 'ar' ? 'ar-SA' : 'en-US', {
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric',
                    })}
                  </span>
                  <span className="blog-category-chip blog-category-chip-dark">{categoryLabel}</span>
                  <span className="blog-readtime">
                    {post.readTime} {lang === 'ar' ? 'دقائق قراءة' : 'min read'}
                  </span>
                </div>
                <h1 className="seo-main-title">{post.title}</h1>
                <p className="blog-article-description">{post.description}</p>
              </div>
            </div>

            <BlogMarkdown content={post.content} />

            <BlogWhatsAppCta articleTitle={post.title} lang={lang} />

            {faqItems.length > 0 && (
              <section className="seo-faq-section blog-faq-wrap">
                <div className="section-heading">
                  <span className="eyebrow">{lang === 'ar' ? 'أسئلة المقال' : 'Article FAQ'}</span>
                  <h2 className="section-title">
                    {lang === 'ar' ? 'أسئلة متكررة مرتبطة بهذا المقال' : 'Frequently Asked Questions'}
                  </h2>
                </div>
                <div className="seo-faq-grid">
                  {faqItems.map((item) => (
                    <article className="seo-faq-card" key={item.q}>
                      <h3>{item.q}</h3>
                      <p>{item.a}</p>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {relatedPosts.length > 0 && (
              <section className="blog-related-section">
                <div className="section-heading">
                  <span className="eyebrow">{lang === 'ar' ? 'مقالات ذات صلة' : 'Related Reading'}</span>
                  <h2 className="section-title">{lang === 'ar' ? 'تابع القراءة' : 'Continue Reading'}</h2>
                </div>
                <div className="blog-related-grid">
                  {relatedPosts.map((item) => (
                    <Link key={item.slug} href={`/${lang}/blog/${item.slug}`} className="blog-related-card">
                      <div className="blog-related-image">
                        <Image src={item.image} alt={item.title} fill sizes="(max-width: 768px) 100vw, 280px" />
                      </div>
                      <div className="blog-related-copy">
                        <h3>{item.title}</h3>
                        <p>{item.description}</p>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </article>
        </div>
      </main>
      <SiteFooter dict={dict} lang={lang} />

      <BlogJsonLd schema={breadcrumbSchema} />
      <BlogJsonLd schema={articleSchema} />
      {faqSchema && <BlogJsonLd schema={faqSchema} />}
    </>
  );
}
