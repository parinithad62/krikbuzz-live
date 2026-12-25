// Where the backend lives. Set VITE_API_URL in client/.env for production.
export const API_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:3000';
export const WS_URL = API_URL.replace(/^http/, 'ws');

export interface Ball {
  type: 'ball';
  matchId: string;
  seq: number;
  innings: number;
  over: number;
  ballInOver: number;
  batter: string;
  bowler: string;
  runs: number;
  extras: number;
  extraType: 'wide' | 'noball' | null;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: string | null;
  commentary: string | null;
}

export interface InningsSummary {
  innings: number;
  battingTeam: string;
  bowlingTeam: string;
  runs: number;
  wickets: number;
  overs: string;
  runRate: number;
}

export interface Scoreboard {
  currentInnings: number;
  target: number | null;
  innings: InningsSummary[];
  lastSeq: number;
}

export interface MatchInfo {
  id: string;
  title: string;
  teamA: string;
  teamB: string;
}

export async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${API_URL}${path}`);
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return (await res.json()) as T;
}
