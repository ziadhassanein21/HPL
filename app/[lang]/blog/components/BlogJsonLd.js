export default function BlogJsonLd({ schema }) {
  if (!schema) return null;

  // Escape "<" to prevent premature </script> closing inside inline JSON-LD.
  const json = JSON.stringify(schema).replace(/</g, '\\u003c');

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: json }}
    />
  );
}
