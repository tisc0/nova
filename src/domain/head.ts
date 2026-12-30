import type { MessageKey } from '../i18n';
import type { Rotation } from '../protocol/physics';
import type { Step } from './types';

/**
 * How far the robot head is turned by hand, in degrees clockwise as the player sees it (0 = upright).
 * The robot has no sidespin setting and does not know its head is turned: the balls sent are the same,
 * only their spin leans with the head. One position gives two spins and holds for the whole drill.
 * These are the four positions of the official app.
 */
export type Head = 0 | 45 | -45 | 90;
export const HEADS: readonly Head[] = [0, 45, -45, 90];

const SPINS: Record<Head, Record<Rotation, MessageKey>> = {
  0: { top: 'topspin', back: 'backspin' },
  45: { top: 'topLeft', back: 'backRight' },
  [-45]: { top: 'topRight', back: 'backLeft' },
  90: { top: 'spinLeft', back: 'spinRight' },
};

export const HEAD_TEXT: Record<Head, MessageKey> = {
  0: 'headUpright',
  45: 'headRight',
  [-45]: 'headLeft',
  90: 'headSide',
};

const flip = (r: Rotation): Rotation => (r === 'top' ? 'back' : 'top');

/**
 * Where the head really goes: drills are written for a right-hander, so the lean is mirrored for a
 * left-hander. On its side it stays put and the two spins are swapped instead (see `spinSteps`).
 */
export const physicalHead = (head: Head = 0, leftHanded = false): Head =>
  leftHanded && head !== 90 && head !== 0 ? (-head as Head) : head;

/** Name of a stored ball's spin for this player: "left" bends towards the player's left. */
export const spinKey = (rotation: Rotation, head: Head = 0, leftHanded = false): MessageKey =>
  SPINS[physicalHead(head, leftHanded)][leftHanded && head === 90 ? flip(rotation) : rotation];

/** The steps to play: unchanged, except for a left-hander with the head on its side. */
export function spinSteps(steps: Step[], head: Head = 0, leftHanded = false): Step[] {
  if (!leftHanded || head !== 90) return steps;
  return steps.map((s) => ({
    ...s,
    variants: s.variants.map((b) => ({
      ...b,
      rotation: flip(b.rotation),
      ...(b.exact && { exact: { ...b.exact, top: b.exact.bottom, bottom: b.exact.top } }),
    })),
  }));
}
