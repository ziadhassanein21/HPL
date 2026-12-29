import Link from 'next/link';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

function splitMarkdownIntoBlocks(markdown) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let current = [];
  let inFence = false;
  let fenceMarker = '';

  const flush = () => {
    const text = current.join('\n').trim();
    if (text) {
      blocks.push(text);
    }
    current = [];
  };

  for (const line of lines) {
    const fenceMatch = line.match(/^\s*(```+|~~~+)/);
    if (fenceMatch) {
      const marker = fenceMatch[1].slice(0, 3);
      if (!inFence) {
        inFence = true;
        fenceMarker = marker;
      } else if (marker === fenceMarker) {
        inFence = false;
        fenceMarker = '';
      }
      current.push(line);
      continue;
    }

    if (!inFence) {
      if (/^\s*---\s*$/.test(line)) {
        flush();
        continue;
      }
      if (/^##\s+/.test(line) && current.length > 0) {
        flush();
      }
    }

    current.push(line);
  }

  flush();
  return blocks;
}

function getHastText(node) {
  if (!node) return '';
  if (node.type === 'text') return node.value || '';
  if (Array.isArray(node.children)) {
    return node.children.map(getHastText).join('');
  }
  return '';
}

function isStandaloneLinkParagraph(node) {
  if (!node || !Array.isArray(node.children)) return false;
  const meaningful = node.children.filter(
    (child) => !(child.type === 'text' && !child.value.trim())
  );
  return (
    meaningful.length > 0 &&
    meaningful.every((child) => child.type === 'element' && child.tagName === 'a')
  );
}

const markdownComponents = {
  // Downgrade any accidental H1 inside article body so the hero title remains the sole H1.
  h1: ({ children }) => <h2>{children}</h2>,
  table: ({ children }) => (
    <div className="seo-specs-table-wrapper">
      <table className="seo-specs-table">{children}</table>
    </div>
  ),
  p: ({ node, children }) => {
    if (isStandaloneLinkParagraph(node)) {
      const linkNodes = node.children.filter(
        (child) => child.type === 'element' && child.tagName === 'a'
      );
      return (
        <div className="blog-cta-links">
          {linkNodes.map((linkNode, idx) => {
            const href = String(linkNode.properties?.href || '');
            const label = getHastText(linkNode);
            const className = `btn ${idx === 0 ? 'btn-primary' : 'btn-secondary'}`;

            if (href.startsWith('/')) {
              return (
                <Link key={`${href}-${idx}`} href={href} className={className}>
                  {label}
                </Link>
              );
            }
            if (/^https?:\/\//i.test(href)) {
              return (
                <a
                  key={`${href}-${idx}`}
                  href={href}
                  className={className}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {label}
                </a>
              );
            }
            return (
              <a key={`${href}-${idx}`} href={href} className={className}>
                {label}
              </a>
            );
          })}
        </div>
      );
    }
    return <p>{children}</p>;
  },
  a: ({ href = '', children }) => {
    if (href.startsWith('/')) {
      return <Link href={href}>{children}</Link>;
    }
    if (/^https?:\/\//i.test(href)) {
      return (
        <a href={href} target="_blank" rel="noopener noreferrer">
          {children}
        </a>
      );
    }
    return <a href={href}>{children}</a>;
  },
};

export default function BlogMarkdown({ content }) {
  const blocks = splitMarkdownIntoBlocks(content);

  return (
    <>
      {blocks.map((block, index) => (
        <div className="seo-content-block" key={index}>
          <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
            {block}
          </ReactMarkdown>
        </div>
      ))}
    </>
  );
}
