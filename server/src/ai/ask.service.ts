import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { RateLimiter } from '../chat/rate-limiter';
import { MatchesService } from '../matches/matches.service';
import { gameInnings } from '../matches/scoreboard';
import { PrismaService } from '../prisma/prisma.service';
import { LlmService } from './llm.service';
import {
  ASK_SYSTEM_PROMPT,
  buildMatchFacts,
  numbersAreGrounded,
  REFUSAL,
} from './match-facts';

// "Ask the match": answers from stored data only.
// 1) build a fact sheet from the database (numbers computed in code),
// 2) the LLM may only use those facts,
// 3) any number in the answer that is not in the facts -> refuse.
@Injectable()
export class AskService {
  private readonly limiter = new RateLimiter(10, 60_000);

  constructor(
    private readonly prisma: PrismaService,
    private readonly matches: MatchesService,
    private readonly llm: LlmService,
  ) {}

  async ask(matchId: string, body: unknown, clientKey: string) {
    const match = await this.matches.assertExists(matchId);
    const raw = (body as { question?: unknown } | null)?.question;
    const question = typeof raw === 'string' ? raw.trim() : '';
    if (!question) throw new BadRequestException('question is required');
    if (question.length > 300)
      throw new BadRequestException('question is too long');
    if (!this.limiter.allow(clientKey)) {
      throw new HttpException(
        'Too many questions, try again in a minute',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const facts = await this.facts(matchId, match.title);
    const answer = await this.llm.complete(
      [
        { role: 'system', content: ASK_SYSTEM_PROMPT },
        { role: 'user', content: `FACTS:\n${facts}\n\nQUESTION: ${question}` },
      ],
      { purpose: 'ask', maxTokens: 120, temperature: 0, timeoutMs: 8000 },
    );

    if (!answer)
      return {
        answer:
          'Ask the match is unavailable right now. Please try again shortly.',
      };
    if (!numbersAreGrounded(answer, facts)) return { answer: REFUSAL };
    return { answer };
  }

  private async facts(matchId: string, title: string) {
    const last = await this.prisma.ball.findFirst({
      where: { matchId },
      orderBy: { seq: 'desc' },
    });
    if (!last) return buildMatchFacts(title, []);
    const [first] = gameInnings(last.innings);
    const balls = await this.prisma.ball.findMany({
      where: { matchId, innings: { gte: first } },
      orderBy: { seq: 'asc' },
    });
    return buildMatchFacts(title, balls);
  }
}
