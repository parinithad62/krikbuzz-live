// Pure helpers for ball commentary: the prompt (ball data only) and a template fallback.
import { Ball } from '@prisma/client';

export function describeBall(b: Ball): string {
  const parts = [
    `over ${b.over}.${b.ballInOver}`,
    `bowler ${b.bowler}`,
    `batter ${b.batter}`,
  ];
  if (b.extraType === 'wide') parts.push('wide, 1 extra run');
  else if (b.extraType === 'noball')
    parts.push(`no-ball, 1 extra run, ${b.runs} off the bat`);
  else if (b.isWicket) parts.push(`WICKET (${b.wicketType})`);
  else parts.push(`${b.runs} run${b.runs === 1 ? '' : 's'}`);
  return parts.join(', ');
}

export function templateCommentary(b: Ball): string {
  if (b.isWicket) {
    return `OUT! ${b.batter} is ${b.wicketType === 'run out' ? 'run out' : `out ${b.wicketType}`} off ${b.bowler}.`;
  }
  if (b.extraType === 'wide') return `Wide from ${b.bowler}, an extra run.`;
  if (b.extraType === 'noball')
    return `No-ball from ${b.bowler}! ${b.batter} gets ${b.runs} off it.`;
  if (b.runs === 6)
    return `SIX! ${b.batter} sends ${b.bowler} into the stands.`;
  if (b.runs === 4)
    return `FOUR! ${b.batter} finds the boundary off ${b.bowler}.`;
  if (b.runs === 0) return `Dot ball. ${b.bowler} beats ${b.batter}.`;
  return `${b.batter} takes ${b.runs} off ${b.bowler}.`;
}

export const COMMENTARY_SYSTEM_PROMPT =
  'You are a lively cricket commentator. Write ONE short line (max 20 words) about the delivery described. ' +
  'Use ONLY the facts given: do not mention the score, totals, records, other players or any number that is not in the facts. ' +
  'No hashtags, no emojis.';
