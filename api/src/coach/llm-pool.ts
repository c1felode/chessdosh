export type LlmResult = { text: string; provider: string };

type Provider = {
  name: string;
  url: string;
  key?: string;
  model?: string;
  headers: (key: string) => Record<string, string>;
  body: (model: string, system: string, user: string) => unknown;
};

const groqModels = [
  process.env.GROQ_MODEL_1,
  process.env.GROQ_MODEL_2,
  process.env.GROQ_MODEL_3,
].filter((model): model is string => !!model);

function openAiBody(model: string, system: string, user: string) {
  return {
    model,
    temperature: 0.3,
    max_tokens: 400,
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
  };
}

function providers(): Provider[] {
  const result: Provider[] = groqModels.map((model) => ({
    name: `groq:${model}`,
    url: 'https://api.groq.com/openai/v1/chat/completions',
    key: process.env.GROQ_API_KEY,
    model,
    headers: (key) => ({ Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }),
    body: openAiBody,
  }));

  if (process.env.GEMINI_API_KEY && process.env.GEMINI_MODEL) {
    result.push({
      name: 'gemini',
      url: `https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_MODEL}:generateContent`,
      key: process.env.GEMINI_API_KEY,
      model: process.env.GEMINI_MODEL,
      headers: (key) => ({ 'x-goog-api-key': key, 'Content-Type': 'application/json' }),
      body: (_model, system, user) => ({
        contents: [{ role: 'user', parts: [{ text: `${system}\n\n${user}` }] }],
        generationConfig: { temperature: 0.3, maxOutputTokens: 400 },
      }),
    });
  }

  if (process.env.CF_ACCOUNT_ID && process.env.CF_API_TOKEN) {
    result.push({
      name: 'cloudflare',
      url: `https://api.cloudflare.com/client/v4/accounts/${process.env.CF_ACCOUNT_ID}/ai/run/@cf/meta/llama-3.1-8b-instruct`,
      key: process.env.CF_API_TOKEN,
      body: (_model, system, user) => ({ messages: [{ role: 'system', content: system }, { role: 'user', content: user }], max_tokens: 400 }),
      headers: (key) => ({ Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }),
    });
  }
  return result;
}

export async function ask(system: string, user: string, lang: string): Promise<LlmResult | null> {
  const pool = providers();
  if (lang === 'uz') pool.sort((a, b) => Number(b.name === 'gemini') - Number(a.name === 'gemini'));

  for (const provider of pool) {
    if (!provider.key) continue;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(provider.url, {
        method: 'POST',
        headers: provider.headers(provider.key),
        body: JSON.stringify(provider.body(provider.model ?? '', system, user)),
        signal: controller.signal,
      });
      if (!response.ok) continue;
      const data = await response.json() as {
        choices?: Array<{ message?: { content?: string } }>;
        result?: { response?: string };
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const candidateText = data.candidates?.[0]?.content?.parts
        ?.map((part) => part.text ?? '')
        .join('')
        .trim();
      const text =
        data.choices?.[0]?.message?.content?.trim() ??
        data.result?.response?.trim() ??
        candidateText;
      if (text) return { text, provider: provider.name };
    } catch {
      // Cool-down is represented by continuing to the next provider.
    } finally {
      clearTimeout(timeout);
    }
  }
  return null;
}
