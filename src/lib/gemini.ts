// Minimal Gemini REST client (no SDK needed). Works with the free Google AI Studio key.
// Set GEMINI_API_KEY in .env.local. Optional: GEMINI_MODEL (default gemini-2.5-flash).

export class GeminiError extends Error {
  status: number;
  code: "NO_API_KEY" | "RATE_LIMIT" | "BAD_RESPONSE" | "UPSTREAM";
  constructor(code: GeminiError["code"], message: string, status = 500) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export interface GeminiPart {
  text?: string;
  inline_data?: { mime_type: string; data: string };
}

export async function geminiJson<T>(opts: {
  parts: GeminiPart[];
  schema: Record<string, unknown>;
  system?: string;
}): Promise<T> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    throw new GeminiError(
      "NO_API_KEY",
      "GEMINI_API_KEY is not set (add it in .env.local)",
      503
    );
  }
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  let res: Response | null = null;
  // free tier = low rate limits, so retry 429/503 with backoff
  for (let attempt = 0; attempt < 3; attempt++) {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        ...(opts.system
          ? { systemInstruction: { parts: [{ text: opts.system }] } }
          : {}),
        contents: [{ role: "user", parts: opts.parts }],
        generationConfig: {
          temperature: 0,
          responseMimeType: "application/json",
          responseSchema: opts.schema,
        },
      }),
    });
    if (res.status !== 429 && res.status !== 503) break;
    await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
  }

  if (!res) throw new GeminiError("UPSTREAM", "No response from Gemini");
  if (res.status === 429) {
    throw new GeminiError(
      "RATE_LIMIT",
      "Gemini free limit reached or busy. Try again in a minute.",
      429
    );
  }
  if (!res.ok) {
    const t = await res.text().catch(() => "");
    throw new GeminiError("UPSTREAM", `Gemini error ${res.status}: ${t.slice(0, 300)}`, 502);
  }

  const json = await res.json();
  const text: string | undefined = json?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new GeminiError("BAD_RESPONSE", "Gemini returned an empty response", 502);
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new GeminiError("BAD_RESPONSE", "Could not parse Gemini's JSON", 502);
  }
}
