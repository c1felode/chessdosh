require('dotenv/config');

async function test(name, url, headers, body) {
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    const data = await response.json();
    const text =
      data.choices?.[0]?.message?.content ||
      data.result?.response ||
      data.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('') ||
      '';
    return {
      provider: name,
      status: response.status,
      ok: response.ok,
      responseLength: text.length,
      errorType: data.error?.type || null,
      errorCode: data.error?.code || null,
      errorMessage: data.error?.message || null,
    };
  } catch (error) {
    return { provider: name, networkError: error.message };
  }
}

async function main() {
  const results = [];
  const { ask } = require('../dist/coach/llm-pool');
  const ru = await ask('You are concise.', 'Answer in Russian: e4 controls the center.', 'ru');
  const uz = await ask('You are concise.', 'Answer in Uzbek: e4 controls the center.', 'uz');
  results.push({
    provider: 'App adapter Russian',
    ok: !!ru,
    source: ru?.provider || null,
    responseLength: ru?.text.length || 0,
  });
  results.push({
    provider: 'App adapter Uzbek',
    ok: !!uz,
    source: uz?.provider || null,
    responseLength: uz?.text.length || 0,
  });
  if (process.env.GEMINI_API_KEY) {
    try {
      const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models', {
        headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY },
        signal: AbortSignal.timeout(8000),
      });
      const data = await response.json();
      const names = (data.models || [])
        .map((model) => model.name)
        .filter((name) => typeof name === 'string' && name.toLowerCase().includes('gemini'))
        .slice(0, 20);
      results.push({ provider: 'Gemini model discovery', status: response.status, ok: response.ok, models: names });
    } catch (error) {
      results.push({ provider: 'Gemini model discovery', networkError: error.message });
    }
  }

  if (process.env.GROQ_API_KEY) {
    const model = process.env.GROQ_MODEL_1;
    if (model) {
      results.push(await test(
        `Groq ${model}`,
        'https://api.groq.com/openai/v1/chat/completions',
        { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, 'Content-Type': 'application/json' },
        {
          model,
          temperature: 0.3,
          max_tokens: 100,
          messages: [{ role: 'user', content: 'Say OK.' }],
        },
      ));
    }
  }

  if (process.env.GEMINI_API_KEY && process.env.GEMINI_MODEL) {
    results.push(await test(
      `Gemini OpenAI-compatible ${process.env.GEMINI_MODEL}`,
      'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
      { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'Content-Type': 'application/json' },
      {
        model: process.env.GEMINI_MODEL,
        temperature: 0.3,
        max_tokens: 100,
        messages: [{ role: 'user', content: 'Say OK.' }],
      },
    ));
    results.push(await test(
      `Gemini ${process.env.GEMINI_MODEL}`,
      `https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_MODEL}:generateContent`,
      { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'Content-Type': 'application/json' },
      {
        contents: [{ role: 'user', parts: [{ text: 'Say OK.' }] }],
        generationConfig: { temperature: 0.3, maxOutputTokens: 100 },
      },
    ));
    for (const candidate of ['gemini-flash-lite-latest', 'gemini-3.1-flash-lite', 'gemini-flash-latest']) {
      results.push(await test(
        `Gemini candidate ${candidate}`,
        `https://generativelanguage.googleapis.com/v1beta/models/${candidate}:generateContent`,
        { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'Content-Type': 'application/json' },
        {
          contents: [{ role: 'user', parts: [{ text: 'Say OK.' }] }],
          generationConfig: { temperature: 0.3, maxOutputTokens: 100 },
        },
      ));
    }
  }

  console.log(JSON.stringify(results));
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
