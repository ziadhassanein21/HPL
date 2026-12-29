const args = process.argv.slice(2);
const modelFlagIndex = args.indexOf('--model');
const model =
  (modelFlagIndex !== -1 && args[modelFlagIndex + 1]) ||
  process.env.GEMINI_MODEL ||
  'gemini-helium';

const apiKey =
  process.env.GEMINI_API_KEY ||
  process.env.GOOGLE_API_KEY ||
  process.env.GOOGLE_GENERATIVE_AI_API_KEY ||
  '';

if (!apiKey) {
  console.error('[GEMINI TEST SKIPPED] No GEMINI_API_KEY found in environment or .env.local.');
  console.error('Set GEMINI_API_KEY locally or test directly inside n8n via Flow 0 ("Test Gemini Model").');
  process.exit(1);
}

const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

const payload = {
  contents: [
    {
      parts: [
        {
          text: 'اقترح موضوع مقال عربي واحد عن قواطع حمامات HPL للمقاولين في السعودية وأعده بصيغة JSON فقط.',
        },
      ],
    },
  ],
  generationConfig: {
    responseMimeType: 'application/json',
    responseSchema: {
      type: 'OBJECT',
      properties: {
        keyword: { type: 'STRING' },
        topic: { type: 'STRING' },
        slug: { type: 'STRING' },
      },
      required: ['keyword', 'topic', 'slug'],
    },
  },
};

console.log(`Testing Gemini structured output on model: ${model}`);

const res = await fetch(url, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'x-goog-api-key': apiKey,
  },
  body: JSON.stringify(payload),
});

for (const [headerName, headerValue] of res.headers.entries()) {
  if (/ratelimit|quota|retry-after/i.test(headerName)) {
    console.log(`Header ${headerName}: ${headerValue}`);
  }
}

const data = await res.json();
if (!res.ok) {
  console.error(`[GEMINI TEST FAILED] HTTP ${res.status}:`, JSON.stringify(data?.error || data));
  if (res.status === 429 && model !== 'gemini-3.5-flash-lite') {
    console.error('Tip: Free-tier quota hit. Re-run with: npm run test:gemini -- --model gemini-3.5-flash-lite');
  }
  process.exit(1);
}

const rawText = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
const parsed = JSON.parse(rawText);

console.log('[GEMINI TEST PASSED]');
console.log('Model:', model);
console.log('Structured output:', JSON.stringify(parsed, null, 2));
console.log('Usage:', JSON.stringify(data?.usageMetadata || {}));
