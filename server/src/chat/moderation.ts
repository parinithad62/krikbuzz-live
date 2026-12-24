// Quick local check that runs before (and without) the LLM. Catches obvious abuse
// instantly and still protects chat if the LLM is down.
const BLOCKED_WORDS = [
  'idiot',
  'stupid',
  'moron',
  'loser',
  'bastard',
  'bitch',
  'fuck',
  'shit',
  'asshole',
  'dumb',
  'kill yourself',
  'kys',
  'chutiya',
  'madarchod',
  'bhenchod',
  'gandu',
  'saala',
  'harami',
];

export function localModeration(text: string): boolean {
  const normalized = text.toLowerCase().replace(/[^a-z\s]/g, ' ');
  return BLOCKED_WORDS.some((w) => new RegExp(`\\b${w}\\b`).test(normalized));
}

export const MODERATION_SYSTEM_PROMPT =
  'You moderate a live cricket fan chat. Reply with exactly one word: BLOCK if the message ' +
  'contains abuse, insults, hate, harassment, threats, slurs or sexual content (in any language, ' +
  'including Hindi or Hinglish), otherwise ALLOW. Normal banter about teams and players is ALLOW.';
