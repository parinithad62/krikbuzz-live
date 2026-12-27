import { Injectable, Logger } from '@nestjs/common';

export interface LlmMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';

// What the call is for. Commentary is "nice to have" and runs on every ball,
// so it gets a small share of the free quota; Ask and moderation always try.
export type LlmPurpose = 'commentary' | 'ask' | 'moderation';

// Commentary: at most one LLM call every COMMENTARY_GAP_MS; other balls use the template.
const COMMENTARY_GAP_MS = Number(process.env.LLM_COMMENTARY_GAP_MS ?? 10000);
const COMMENTARY_BACKOFF_MS = 5 * 60_000;

// Thin client for Groq's OpenAI-compatible chat API.
// Returns null instead of throwing, so callers always have a fallback path.
@Injectable()
export class LlmService {
  private readonly logger = new Logger(LlmService.name);
  private commentaryNextAt = 0; // earliest time commentary may call the LLM again

  async complete(
    messages: LlmMessage[],
    opts: {
      purpose: LlmPurpose;
      maxTokens?: number;
      temperature?: number;
      timeoutMs?: number;
    },
  ): Promise<string | null> {
    if (!process.env.LLM_API_KEY) return null;
    if (opts.purpose === 'commentary') {
      if (Date.now() < this.commentaryNextAt) return null;
      this.commentaryNextAt = Date.now() + COMMENTARY_GAP_MS;
    }
    try {
      const res = await fetch(GROQ_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.LLM_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(this.buildBody(messages, opts)),
        signal: AbortSignal.timeout(opts.timeoutMs ?? 5000),
      });
      if (!res.ok) {
        const reason = (await res.text().catch(() => '')).slice(0, 200);
        if (res.status === 429 && opts.purpose === 'commentary') {
          // Only commentary backs off; Ask and moderation use their own model.
          this.commentaryNextAt = Date.now() + COMMENTARY_BACKOFF_MS;
        }
        this.logger.warn(`LLM HTTP ${res.status} (${opts.purpose}): ${reason}`);
        return null;
      }
      const json = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      return json.choices?.[0]?.message?.content?.trim() || null;
    } catch (err) {
      this.logger.warn(`LLM call failed: ${String(err)}`);
      return null;
    }
  }

  // Groq rate limits are per model, so commentary (many small calls) uses one
  // model and Ask + moderation use another: commentary can never starve them.
  private modelFor(purpose: LlmPurpose): string {
    if (purpose === 'commentary') {
      return process.env.LLM_COMMENTARY_MODEL ?? 'openai/gpt-oss-20b';
    }
    return process.env.LLM_MODEL ?? 'openai/gpt-oss-120b';
  }

  private buildBody(
    messages: LlmMessage[],
    opts: { purpose: LlmPurpose; maxTokens?: number; temperature?: number },
  ) {
    const model = this.modelFor(opts.purpose);
    const maxTokens = opts.maxTokens ?? 120;
    const body: Record<string, unknown> = {
      model,
      messages,
      temperature: opts.temperature ?? 0.2,
      max_completion_tokens: maxTokens,
    };
    // gpt-oss models "think" before answering, and that thinking uses tokens
    // from the same budget. Keep it short and leave room for the answer.
    if (model.startsWith('openai/gpt-oss')) {
      body.reasoning_effort = 'low';
      body.include_reasoning = false;
      body.max_completion_tokens = maxTokens + 400;
    }
    return body;
  }
}
