import path from 'path';
import { loadAndValidateAllBlogPosts, SUPPORTED_LOCALES } from '../lib/blog-validator.mjs';

function parseArgs(argv) {
  let contentRoot;
  let publicRoot;

  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--content-dir' && argv[i + 1]) {
      contentRoot = path.resolve(argv[i + 1]);
      i += 1;
    } else if (argv[i] === '--public-dir' && argv[i + 1]) {
      publicRoot = path.resolve(argv[i + 1]);
      i += 1;
    }
  }

  return { contentRoot, publicRoot };
}

try {
  const { contentRoot, publicRoot } = parseArgs(process.argv.slice(2));
  const postsByLocale = loadAndValidateAllBlogPosts({ contentRoot, publicRoot });

  console.log('[BLOG VALIDATION PASSED]');
  for (const lang of SUPPORTED_LOCALES) {
    const posts = postsByLocale[lang] || [];
    const slugs = posts.map((post) => post.slug).join(', ') || '(none)';
    console.log(`- ${lang}: ${posts.length} article(s) [${slugs}]`);
  }
} catch (error) {
  console.error('[BLOG VALIDATION FAILED]');
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
