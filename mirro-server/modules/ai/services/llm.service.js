const { AppError } = require('../../../shared/utils/appError');

const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';

function extractJsonText(rawText) {
  let text = String(rawText || '').trim();
  if (!text) return '';

  // Strip fenced markdown block if Gemini wraps JSON in ```json ... ```
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenced && fenced[1]) {
    text = fenced[1].trim();
  }

  if (text.startsWith('{') || text.startsWith('[')) {
    return text;
  }

  // Fallback: locate outer JSON object/array slice if surrounded by extra prose
  const firstObj = text.indexOf('{');
  const lastObj = text.lastIndexOf('}');
  if (firstObj !== -1 && lastObj > firstObj) {
    return text.slice(firstObj, lastObj + 1);
  }

  const firstArr = text.indexOf('[');
  const lastArr = text.lastIndexOf(']');
  if (firstArr !== -1 && lastArr > firstArr) {
    return text.slice(firstArr, lastArr + 1);
  }

  return text;
}

function extractTextFromCandidate(candidate) {
  const parts = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
  // Filter out Gemini 2.5 thinking parts (thought: true) so we only read the final JSON output
  const outputText = parts
    .filter((p) => p && !p.thought && typeof p.text === 'string')
    .map((p) => p.text)
    .join('')
    .trim();

  if (outputText) return outputText;

  // Fallback if provider doesn't tag thought flag cleanly
  return parts
    .filter((p) => p && typeof p.text === 'string')
    .map((p) => p.text)
    .join('')
    .trim();
}

/**
 * Calls Google Gemini REST API using Node's native fetch() and returns parsed JSON.
 */
async function generateJsonWithGemini({
  systemPrompt,
  userPrompt,
  responseSchema,
  maxOutputTokens = 4096,
}) {
  const apiKey = process.env.AI_API_KEY || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new AppError(
      'AI_API_KEY is not configured in mirro-server/.env (add your Gemini API key).',
      500,
      'AI_NOT_CONFIGURED'
    );
  }

  const model = process.env.AI_MODEL || DEFAULT_GEMINI_MODEL;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const generationConfig = {
    temperature: 0.2,
    maxOutputTokens,
    responseMimeType: 'application/json',
    ...(responseSchema ? { responseSchema } : {}),
  };

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemPrompt }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: userPrompt }],
        },
      ],
      generationConfig,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new AppError(
      `Gemini API error (${res.status}): ${errText.slice(0, 300)}`,
      502,
      'AI_PROVIDER_ERROR'
    );
  }

  const json = await res.json();
  const candidate = json?.candidates?.[0];
  const finishReason = candidate?.finishReason;
  const rawText = extractTextFromCandidate(candidate);

  if (!rawText) {
    console.error('[AI] Gemini returned empty text. finishReason:', finishReason);
    throw new AppError('Gemini returned an empty response', 502, 'AI_INVALID_RESPONSE');
  }

  const cleaned = extractJsonText(rawText);
  try {
    return JSON.parse(cleaned);
  } catch (err) {
    console.error(
      `[AI] Failed to parse Gemini JSON (model=${model}, finishReason=${finishReason}, len=${rawText.length}):`,
      err.message,
      '\nPreview:',
      rawText.slice(0, 300)
    );
    if (finishReason === 'MAX_TOKENS') {
      throw new AppError(
        'Gemini response was cut off before finishing JSON. Try again or narrow the focus.',
        502,
        'AI_INVALID_RESPONSE'
      );
    }
    throw new AppError('Gemini returned invalid JSON', 502, 'AI_INVALID_RESPONSE');
  }
}

module.exports = {
  generateJsonWithGemini,
};
