import { Injectable, Logger } from '@nestjs/common';

export interface LlmMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';

// Thin client for Groq's OpenAI-compatible chat API.
// Returns null instead of throwing, so callers always have a fallback path.
@Injectable()
export class LlmService {
  private readonly logger = new Logger(LlmService.name);
  private pausedUntil = 0; // after a rate-limit error we stop calling for a while

  get enabled(): boolean {
    return Boolean(process.env.LLM_API_KEY) && Date.now() >= this.pausedUntil;
  }

  async complete(
    messages: LlmMessage[],
    opts: { maxTokens?: number; temperature?: number; timeoutMs?: number } = {},
  ): Promise<string | null> {
    if (!this.enabled) return null;
    try {
      const res = await fetch(GROQ_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.LLM_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: process.env.LLM_MODEL ?? 'llama-3.1-8b-instant',
          messages,
          max_tokens: opts.maxTokens ?? 120,
          temperature: opts.temperature ?? 0.2,
        }),
        signal: AbortSignal.timeout(opts.timeoutMs ?? 5000),
      });
      if (res.status === 429) {
        this.pausedUntil = Date.now() + 60_000;
        this.logger.warn('LLM rate limited, using fallbacks for 60 s');
        return null;
      }
      if (!res.ok) {
        this.logger.warn(`LLM HTTP ${res.status}`);
        return null;
      }
      const json = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      return json.choices?.[0]?.message?.content?.trim() ?? null;
    } catch (err) {
      this.logger.warn(`LLM call failed: ${String(err)}`);
      return null;
    }
  }
}
