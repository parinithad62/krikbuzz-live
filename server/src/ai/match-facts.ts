// Turns stored balls into a plain-text fact sheet for "Ask the match".
// All totals and "top" values are computed HERE in code, so the LLM never has
// to do arithmetic: it only picks facts from this sheet.
import { Ball } from '@prisma/client';
import { OVERS_PER_INNINGS } from '../simulator/cricket';
import { buildScoreboard, InningsSummary } from '../matches/scoreboard';

function inningsBlock(s: InningsSummary): string {
  const batters = s.batters
    .map(
      (b) =>
        `${b.name} ${b.runs} runs off ${b.balls} balls (fours ${b.fours}, sixes ${b.sixes})${b.out ? `, out ${b.howOut}` : ', not out'}`,
    )
    .join('; ');
  const bowlers = s.bowlers
    .map(
      (b) => `${b.name} ${b.overs} overs, ${b.runs} runs, ${b.wickets} wickets`,
    )
    .join('; ');
  return [
    `Innings ${s.innings}: ${s.battingTeam} batting against ${s.bowlingTeam}. Score ${s.runs}/${s.wickets} in ${s.overs} overs, run rate ${s.runRate}, extras ${s.extras}.`,
    `Batters in innings ${s.innings}: ${batters || 'none yet'}.`,
    `Bowlers in innings ${s.innings}: ${bowlers || 'none yet'}.`,
  ].join('\n');
}

export function buildMatchFacts(title: string, balls: Ball[]): string {
  if (balls.length === 0)
    return `Match: ${title}. No balls have been bowled yet.`;
  const board = buildScoreboard(balls);
  const game = Math.ceil(board.currentInnings / 2);
  const allBatters = board.innings.flatMap((i) =>
    i.batters.map((b) => ({ ...b, team: i.battingTeam })),
  );
  const allBowlers = board.innings.flatMap((i) =>
    i.bowlers.map((b) => ({ ...b, team: i.bowlingTeam })),
  );

  const top = [...allBatters].sort((a, b) => b.runs - a.runs)[0];
  const bestBowler = [...allBowlers].sort(
    (a, b) => b.wickets - a.wickets || a.runs - b.runs,
  )[0];
  const mostSixes = [...allBatters].sort((a, b) => b.sixes - a.sixes)[0];
  const totalFours = allBatters.reduce((s, b) => s + b.fours, 0);
  const totalSixes = allBatters.reduce((s, b) => s + b.sixes, 0);
  const lastBalls = balls
    .slice(-6)
    .map(
      (b) =>
        `${b.over}.${b.ballInOver} ${b.bowler} to ${b.batter}: ${b.isWicket ? `wicket (${b.wicketType})` : b.extraType ? `${b.extraType}` : `${b.runs} runs`}`,
    );

  const lines = [
    `Match: ${title}. This is game ${game} of the looping demo match. Each innings has ${OVERS_PER_INNINGS} overs.`,
    `Current innings: ${board.currentInnings}.`,
    board.target !== null
      ? `Target for the chasing team: ${board.target}.`
      : 'No target yet (first innings of this game).',
    ...board.innings.map(inningsBlock),
    top
      ? `Top scorer this game: ${top.name} (${top.team}) with ${top.runs} runs.`
      : '',
    bestBowler
      ? `Best bowler this game: ${bestBowler.name} with ${bestBowler.wickets} wickets for ${bestBowler.runs} runs.`
      : '',
    mostSixes && mostSixes.sixes > 0
      ? `Most sixes this game: ${mostSixes.name} with ${mostSixes.sixes}.`
      : 'No sixes hit this game yet.',
    `Total fours this game: ${totalFours}. Total sixes this game: ${totalSixes}.`,
    `Last 6 deliveries: ${lastBalls.join('; ')}.`,
  ];
  return lines.filter(Boolean).join('\n');
}

export const REFUSAL = "I can't answer that from the match data I have.";

export const ASK_SYSTEM_PROMPT =
  'You answer questions about a live cricket match using ONLY the FACTS provided. ' +
  'Rules: 1) Every number in your answer must appear in the FACTS exactly. Never calculate, estimate or guess. ' +
  `2) If the FACTS do not contain the answer (for example other matches, real-world players, predictions of the future, ` +
  `or anything not listed), reply exactly: "${REFUSAL}" ` +
  '3) Answer in one or two short sentences.';

// Guardrail after the LLM: if the answer contains any number that is not in the
// facts, we do not trust it and refuse instead.
export function numbersAreGrounded(answer: string, facts: string): boolean {
  const factNumbers = new Set(facts.match(/\d+(?:\.\d+)?/g) ?? []);
  const answerNumbers = answer.match(/\d+(?:\.\d+)?/g) ?? [];
  return answerNumbers.every((n) => factNumbers.has(n));
}
