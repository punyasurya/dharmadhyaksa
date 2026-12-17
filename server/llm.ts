/**
 * Lapisan LLM yang bisa diganti (GDD §8.6). Logika game hanya mengenal
 * `LLMClient`; penyedia (enrai, mock, atau lainnya) dipilih lewat env.
 */

export type Pesan = { role: "system" | "user" | "assistant"; content: string };

export type OpsiChat = {
  temperature?: number;
  maxTokens?: number;
  /** Minta keluaran JSON (response_format json_object). */
  json?: boolean;
};

export interface LLMClient {
  readonly nama: string;
  chat(pesan: Pesan[], opsi?: OpsiChat): Promise<string>;
}

// ─── Antrean sederhana untuk batas paralel penyedia ──────────────────────

export class Antrean {
  private aktif = 0;
  private tunggu: (() => void)[] = [];
  constructor(private readonly maks: number) {}

  async jalankan<T>(f: () => Promise<T>): Promise<T> {
    if (this.aktif >= this.maks) await new Promise<void>((r) => this.tunggu.push(r));
    this.aktif++;
    try {
      return await f();
    } finally {
      this.aktif--;
      this.tunggu.shift()?.();
    }
  }
}

// ─── Adapter OpenAI-compatible (enrai) ───────────────────────────────────

export type KonfigurasiOpenAI = {
  baseUrl: string;
  apiKey: string;
  model: string;
  paralel: number;
  timeoutMs: number;
};

export class OpenAICompatibleClient implements LLMClient {
  readonly nama: string;
  private readonly antrean: Antrean;

  constructor(private readonly k: KonfigurasiOpenAI) {
    this.nama = `openai-compatible:${k.model}`;
    this.antrean = new Antrean(k.paralel);
  }

  chat(pesan: Pesan[], opsi: OpsiChat = {}): Promise<string> {
    return this.antrean.jalankan(async () => {
      const res = await fetch(`${this.k.baseUrl.replace(/\/$/, "")}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.k.apiKey}` },
        body: JSON.stringify({
          model: this.k.model,
          messages: pesan,
          temperature: opsi.temperature ?? 0.7,
          max_tokens: opsi.maxTokens ?? 400,
          stream: false,
          ...(opsi.json ? { response_format: { type: "json_object" } } : {}),
        }),
        signal: AbortSignal.timeout(this.k.timeoutMs),
      });
      if (!res.ok) {
        const teks = await res.text().catch(() => "");
        throw new GalatLLM(`HTTP ${res.status}: ${teks.slice(0, 200)}`, res.status);
      }
      const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      const isi = data.choices?.[0]?.message?.content;
      if (typeof isi !== "string") throw new GalatLLM("respons tanpa choices[0].message.content");
      return isi;
    });
  }
}

export class GalatLLM extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

// ─── Pemilihan dari env ──────────────────────────────────────────────────

/**
 * Env:
 * - `LLM_MODE`: `enrai` atau `mock` (bawaan: `enrai` bila `ENRAI_API_KEY` ada, selain itu `mock`)
 * - `ENRAI_API_KEY`, `ENRAI_BASE_URL` (bawaan https://enrai.web.id/v1),
 *   `ENRAI_MODEL` (bawaan "DeepSeek V4.1 Flash"), `ENRAI_PARALEL` (bawaan 1, sesuai free tier)
 */
export async function buatLLMClient(env: NodeJS.ProcessEnv = process.env): Promise<LLMClient> {
  const mode = env.LLM_MODE ?? (env.ENRAI_API_KEY ? "enrai" : "mock");
  if (mode === "mock") {
    const { MockClient } = await import("./llm-mock");
    return new MockClient();
  }
  if (mode !== "enrai") throw new Error(`LLM_MODE tidak dikenal: ${mode}`);
  if (!env.ENRAI_API_KEY) throw new Error("LLM_MODE=enrai butuh ENRAI_API_KEY");
  return new OpenAICompatibleClient({
    baseUrl: env.ENRAI_BASE_URL ?? "https://enrai.web.id/v1",
    apiKey: env.ENRAI_API_KEY,
    model: env.ENRAI_MODEL ?? "DeepSeek V4.1 Flash",
    paralel: Number(env.ENRAI_PARALEL ?? 1),
    timeoutMs: Number(env.ENRAI_TIMEOUT_MS ?? 30_000),
  });
}
