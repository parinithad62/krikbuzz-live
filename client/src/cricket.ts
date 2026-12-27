import type { Ball } from './api';

// Team colours used across the page (fictional teams, so our own palette).
export const TEAM_COLORS: Record<string, string> = {
  'Bengaluru Blazers': 'var(--blazers)',
  'Chennai Chargers': 'var(--chargers)',
};

export function teamColor(name?: string): string {
  return (name && TEAM_COLORS[name]) || 'var(--ink-soft)';
}

// Short code shown on the score strip: "Bengaluru Blazers" -> "BLZ".
export function teamCode(name: string): string {
  const last = name.split(' ').pop() ?? name;
  return last.slice(0, 3).toUpperCase();
}

// What a ball shows in its circle.
export function ballMark(b: Ball): string {
  if (b.isWicket) return 'W';
  if (b.extraType === 'wide') return 'wd';
  if (b.extraType === 'noball') return b.runs ? `nb${b.runs}` : 'nb';
  return String(b.runs);
}

export function ballKind(b: Ball): 'wicket' | 'six' | 'four' | 'extra' | 'dot' | 'run' {
  if (b.isWicket) return 'wicket';
  if (b.runs === 6) return 'six';
  if (b.runs === 4) return 'four';
  if (b.extraType) return 'extra';
  return b.runs === 0 ? 'dot' : 'run';
}

export function ballWords(b: Ball): string {
  if (b.isWicket) return `wicket, ${b.wicketType ?? 'out'}`;
  if (b.extraType === 'wide') return 'wide';
  if (b.extraType === 'noball') return `no-ball, ${b.runs} off the bat`;
  if (b.runs === 0) return 'dot ball';
  return `${b.runs} run${b.runs === 1 ? '' : 's'}`;
}
