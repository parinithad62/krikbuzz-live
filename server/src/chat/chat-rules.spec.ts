import { localModeration } from './moderation';
import { RateLimiter } from './rate-limiter';

describe('chat rate limiter', () => {
  it('allows 5 messages per 10 seconds, then blocks, then allows again', () => {
    const limiter = new RateLimiter(5, 10_000);
    const t = 1_000_000;
    for (let i = 0; i < 5; i++) expect(limiter.allow('fan', t + i)).toBe(true);
    expect(limiter.allow('fan', t + 100)).toBe(false);
    expect(limiter.allow('other-fan', t + 100)).toBe(true);
    expect(limiter.allow('fan', t + 10_001)).toBe(true);
  });
});

describe('local moderation', () => {
  it('blocks obvious abuse and allows normal banter', () => {
    expect(localModeration('you are an IDIOT')).toBe(true);
    expect(localModeration('What a shot! Blazers will win this')).toBe(false);
  });
});
