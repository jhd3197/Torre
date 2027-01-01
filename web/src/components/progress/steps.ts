// Where each skill stands on the staircase of My progress.
import type { SkillRow } from '../CoachHome';

export const LEVELS = ['weak', 'fair', 'good', 'strong'] as const;
export type Level = typeof LEVELS[number];
export interface Step { level: Level; skills: SkillRow[] }

/** A skill nobody has seen in a few games or puzzles says nothing about you, so it stays off the stairs. */
export const SEEN = 3;

/** The coach calls a weakness fixed at 75 (coach_focus.py), so that is where the top step begins. */
export const levelOf = (mastery: number): Level => mastery >= 75 ? 'strong' : mastery >= 60 ? 'good' : mastery >= 40 ? 'fair' : 'weak';

export function stairs(skills: SkillRow[]): Step[] {
  const seen = skills.filter(row => row.events >= SEEN);
  return LEVELS.map(level => ({ level, skills: seen.filter(row => levelOf(row.mastery) === level).sort((a, b) => a.mastery - b.mastery) }));
}

/** How much of the width a step takes: more skills, more room, and an empty one still shows its name. */
export const room = (count: number) => Math.max(1.6, count);

/** The two low steps leave the sky above them free. Its width in percent when Rooky's words fit there, else 0. */
export function skyOver(steps: Step[]) {
  const [first, second, ...rest] = steps.map(step => room(step.skills.length));
  const share = (first + second) / (first + second + rest.reduce((sum, width) => sum + width, 0));
  return share >= 0.4 ? Math.round(share * 100) - 2 : 0;
}
