import { describe, expect, it } from 'vitest';
import { drillSchema } from '../storage/schemas';
import { ballToWire, newStep } from './ball';
import { exportCsv, importCsv } from './csv';
import { factoryDrill } from './defaults';
import { HEADS, physicalHead, spinKey, spinSteps } from './head';
import { importShared } from './importShared';
import { buildLibrary, createDrill } from './library';
import { IDLE_PROGRAM, ProgramPlayer, type ProgramState } from './program';
import { decodeShare, encodeShare } from './share';

/**
 * Side a ball bends to, from the wheels alone: it bends away from the faster wheel. The top wheel is
 * at `head` degrees clockwise as the player sees it. Returns [right, up] for the player.
 */
function bend(head: number, rotation: 'top' | 'back'): [number, number] {
  const { top, bottom } = ballToWire({ ...newStep().variants[0]!, rotation });
  const a = (head * Math.PI) / 180;
  const s = Math.sign(bottom - top);
  return [Math.round(s * Math.sin(a) * 10) + 0, Math.round(s * Math.cos(a) * 10) + 0];
}

describe('robot head', () => {
  it('names the spins after the side the ball bends to', () => {
    for (const head of HEADS)
      for (const rotation of ['top', 'back'] as const) {
        const [right, up] = bend(head, rotation);
        const key = spinKey(rotation, head);
        expect(/right/i.test(key), key).toBe(right > 0);
        expect(/left/i.test(key), key).toBe(right < 0);
        expect(/^top/.test(key), key).toBe(up < 0);
        expect(/^back/.test(key), key).toBe(up > 0);
      }
  });

  it('mirrors the bend for a left-hander', () => {
    for (const head of HEADS)
      for (const rotation of ['top', 'back'] as const) {
        const step = newStep();
        step.variants[0]!.rotation = rotation;
        const played = spinSteps([step], head, true)[0]!.variants[0]!.rotation;
        const [right, up] = bend(head, rotation);
        const [mRight, mUp] = bend(physicalHead(head, true), played);
        expect([mRight + right, mUp - up]).toEqual([0, 0]);
        // What the left-hander reads is what the robot does.
        expect(spinKey(rotation, head, true)).toBe(spinKey(played, physicalHead(head, true)));
      }
  });

  it('sends the same balls whatever the head, for a right-hander', () => {
    const steps = factoryDrill('push(b)-loop(f)')!.levels[0]!;
    for (const head of HEADS) expect(spinSteps(steps, head, false)).toBe(steps);
  });

  it('keeps the head in the CSV, the links and the backup, and leaves it out when upright', async () => {
    const start = buildLibrary([], null);
    const folder = start.folders.find((f) => !f.builtIn)!.id;
    let { lib } = createDrill(start, folder, 'Side', [newStep()], false, -45);
    lib = createDrill(lib, folder, 'Plain', [newStep()]).lib;
    const byName = (l: typeof lib, n: string) => Object.values(l.drills).find((d) => d.name === n)!;
    expect('head' in byName(lib, 'Plain')).toBe(false);

    const back = importCsv(start, exportCsv(lib)).lib;
    expect(byName(back, 'Side').head).toBe(-45);
    expect('head' in byName(back, 'Plain')).toBe(false);

    const { name, shuffle, head, levels } = byName(lib, 'Side');
    const shared = await decodeShare(
      await encodeShare({ kind: 'drill', drill: { name, shuffle, head, levels } }),
    );
    expect(byName(importShared(start, [], shared!, folder).lib, 'Side').head).toBe(-45);

    expect(drillSchema.parse(byName(lib, 'Side')).head).toBe(-45);
    expect(drillSchema.safeParse({ ...byName(lib, 'Side'), head: 30 }).success).toBe(false);
  });

  it('gives time to turn the head between two drills of a program', () => {
    let state: ProgramState = IDLE_PROGRAM;
    const player = new ProgramPlayer({
      startDrill: () => true,
      minRest: (next) => (next.drillId === 'side' ? 30 : 0),
      onChange: (s) => (state = s),
    });
    const base = {
      level: 1,
      mode: 'reps',
      reps: 1,
      timeSeconds: 1,
      pauseSeconds: 0,
      restSeconds: 0,
    } as const;
    const items = ['a', 'side', 'b'].map((drillId) => ({ ...base, id: drillId, drillId }));
    player.start({ id: 'p', name: 'p', updatedAt: '', items });
    player.onDrillFinished('completed');
    expect([state.phase, state.restRemaining]).toEqual(['rest', 30]);
    player.skipRest();
    player.onDrillFinished('completed');
    expect([state.phase, state.index]).toEqual(['drill', 2]);
    player.stop();
  });
});
