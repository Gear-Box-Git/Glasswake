import { describe, expect, it } from 'vitest';
import { SIM } from '../src/sim/config';
import { Round } from '../src/sim/round';
import { addWall, field, ofType, press, run } from './helpers';

describe('steering', () => {
  it('never stops moving', () => {
    const round = new Round(field, 2);
    run(round, 1);
    expect(round.riders[0]!.x).toBeCloseTo(1000 + SIM.rider.speed, 0);
  });

  it('turns in a smooth curve, right when steer is positive', () => {
    const round = new Round(field, 2);
    let last = 0;
    for (let i = 0; i < 60; i++) {
      round.step([press({ steer: 1 })]);
      const { heading } = round.riders[0]!;
      expect(heading - last).toBeLessThanOrEqual(SIM.rider.turnRate * SIM.dt + 1e-9);
      expect(heading).toBeGreaterThan(last);
      last = heading;
    }
    expect(round.riders[0]!.y).toBeGreaterThan(1000);
  });

  it('ignores steering that is out of range or not a number', () => {
    const a = new Round(field, 2);
    const b = new Round(field, 2);
    run(a, 0.5, [press({ steer: 50 }), press({ steer: Number.NaN })]);
    run(b, 0.5, [press({ steer: 1 }), press({ steer: 0 })]);
    expect(a.riders).toEqual(b.riders);
  });
});

describe('walls', () => {
  it('leaves one unbroken wall behind the rear wheel', () => {
    const round = new Round(field, 2);
    run(round, 2, [press({ steer: 0.3 })]);
    const runs = round.walls.runs(0);
    expect(runs).toHaveLength(1);
    const end = runs[0]!.at(-1)!;
    const r = round.riders[0]!;
    expect(Math.hypot(end.bx - r.x, end.by - r.y)).toBeLessThan(SIM.wall.spacing);
  });

  it("puts you out when you hit a rival's wall, without running through it", () => {
    const round = new Round(field, 2);
    addWall(round, 1, 1300, 900, 1300, 1100);
    const crash = ofType(run(round, 2), 'crash')[0]!;
    expect(crash).toMatchObject({ rider: 0, cause: { kind: 'wall', owner: 1 } });
    expect(crash.x).toBeLessThan(1300);
    expect(crash.x).toBeGreaterThan(1300 - SIM.rider.radius - SIM.wall.halfWidth - 5);
    expect(round.winner).toBe(1);
  });

  it('puts you out when you circle back into your own wall', () => {
    const round = new Round(field, 2);
    const crash = ofType(run(round, 4, [press({ steer: 1 })]), 'crash')[0]!;
    expect(crash).toMatchObject({ rider: 0, cause: { kind: 'wall', owner: 0 } });
  });

  it('never crashes you into the wall still coming off your wheel, at any steering', () => {
    for (let steer = -1; steer <= 1; steer += 0.25) {
      const round = new Round(field, 2);
      expect(ofType(run(round, 1.2, [press({ steer })]), 'crash')).toHaveLength(0);
    }
  });

  it('puts you out at the arena edge', () => {
    const round = new Round(field, 2);
    Object.assign(round.riders[0]!, { x: 5800 });
    expect(ofType(run(round, 2), 'crash')[0]).toMatchObject({ rider: 0, cause: { kind: 'edge' } });
  });

  it('puts you out at a solid block', () => {
    const block = [
      { x: 1300, y: 900 },
      { x: 1400, y: 900 },
      { x: 1400, y: 1100 },
      { x: 1300, y: 1100 },
    ];
    const round = new Round({ ...field, blocks: [block] }, 2);
    expect(ofType(run(round, 2), 'crash')[0]).toMatchObject({ rider: 0, cause: { kind: 'edge' } });
  });
});

describe('cycle against cycle', () => {
  it('puts both out in a head-on crash, and nobody wins', () => {
    const round = new Round(field, 2);
    Object.assign(round.riders[1]!, { x: 1600, y: 1000, heading: Math.PI });
    const events = run(round, 3);
    expect(ofType(events, 'crash')).toHaveLength(2);
    expect(ofType(events, 'roundOver')).toEqual([{ type: 'roundOver', winner: null }]);
  });

  it('puts out only the one who rides into the side of the other', () => {
    const round = new Round(field, 2);
    // Rider 1 rides down into the middle of rider 0.
    Object.assign(round.riders[1]!, {
      x: 1040,
      y: 1000 - SIM.rider.length - 14,
      heading: Math.PI / 2,
    });
    const crash = ofType(run(round, 0.1), 'crash');
    expect(crash).toHaveLength(1);
    expect(crash[0]).toMatchObject({ rider: 1, cause: { kind: 'cycle', other: 0 } });
  });
});

describe('pinch', () => {
  it('leaves one gap that a cycle fits through', () => {
    const round = new Round(field, 2);
    run(round, 0.5);
    const events = run(round, 1, [press({ pinch: true })]);
    expect(ofType(events, 'pinchStart')).toHaveLength(1);
    expect(ofType(events, 'pinchEnd')).toHaveLength(1);
    const runs = round.walls.runs(0);
    expect(runs).toHaveLength(2);
    const gap = runs[1]![0]!.ax - runs[0]!.at(-1)!.bx;
    expect(gap).toBeCloseTo(SIM.pinch.gap, -1);
    expect(gap).toBeGreaterThan(4 * (SIM.rider.radius + SIM.wall.halfWidth) - 1);

    const middle = runs[1]![0]!.ax - gap / 2;
    Object.assign(round.riders[1]!, { x: middle, y: 1200, heading: -Math.PI / 2 });
    expect(ofType(run(round, 1.5), 'crash')).toHaveLength(0);
  });

  it('needs a new press and a rest before the next gap', () => {
    const round = new Round(field, 2);
    run(round, 0.1);
    expect(ofType(run(round, 4, [press({ pinch: true })]), 'pinchStart')).toHaveLength(1);
    run(round, 0.1);
    expect(ofType(run(round, 0.1, [press({ pinch: true })]), 'pinchStart')).toHaveLength(1);
    run(round, 1);
    const early = run(round, 0.1, [press({ pinch: true })]);
    expect(ofType(early, 'pinchStart')).toHaveLength(0);
    expect(ofType(early, 'pinchRefused')).toHaveLength(1);
  });

  it('ignores a button that was already down when the round began', () => {
    const round = new Round(field, 2);
    expect(ofType(run(round, 1, [press({ pinch: true })]), 'pinchStart')).toHaveLength(0);
  });
});

describe('glow', () => {
  const rideBeside = (owner: number, gap: number) => {
    const round = new Round(field, 2);
    addWall(round, owner, 900, 1000 + gap, 2500, 1000 + gap);
    run(round, 2);
    return round.riders[0]!;
  };

  it('speeds you up beside your own wall', () => {
    expect(rideBeside(0, 20).speed).toBeGreaterThan(SIM.rider.speed * 1.4);
  });

  it("slows you down beside a rival's wall", () => {
    expect(rideBeside(1, 20).speed).toBeLessThan(SIM.rider.speed * 0.75);
  });

  it('works on both sides, and does nothing further out', () => {
    expect(rideBeside(0, -20).speed).toBeCloseTo(rideBeside(0, 20).speed, 6);
    expect(rideBeside(0, SIM.glow.radius + 2).speed).toBeCloseTo(SIM.rider.speed, 6);
  });

  it('gives nothing for the wall you have only just laid', () => {
    const round = new Round(field, 2);
    for (let i = 0; i < 1 / SIM.dt; i++) {
      round.step([press({ steer: 1 })]);
      expect(round.riders[0]!.ownGlow).toBe(0);
    }
  });
});

describe('Break', () => {
  it('charges beside a wall, and says so once when full', () => {
    const round = new Round(field, 2);
    run(round, 1);
    expect(round.riders[0]!.charge).toBe(0);
    addWall(round, 0, 1100, 1020, 3000, 1020);
    const events = run(round, SIM.break.fillTime + 0.5);
    expect(round.riders[0]!.charge).toBe(1);
    expect(ofType(events, 'breakReady')).toHaveLength(1);
  });

  it('shatters the wall ahead so you can ride through, leaving the rest standing', () => {
    const round = new Round(field, 2);
    addWall(round, 1, 1250, 800, 1250, 1200);
    run(round, 0.5);
    round.riders[0]!.charge = 1;
    const events = run(round, 1.5, [press({ brk: true })]);
    const hits = ofType(events, 'break');
    expect(hits).toHaveLength(1);
    expect(hits[0]!.pieces.length).toBeGreaterThan(5);
    expect(hits[0]!.pieces.every((p) => p.owner === 1)).toBe(true);
    expect(ofType(events, 'crash')).toHaveLength(0);
    expect(round.riders[0]!.x).toBeGreaterThan(1250);

    const left = round.walls.runs(1).filter((r) => r[0]!.s0 < 0);
    expect(left).toHaveLength(2);
    expect(left[0]!.at(-1)!.by).toBeCloseTo(1000 - SIM.break.halfWidth, 6);
    expect(left[1]![0]!.ay).toBeCloseTo(1000 + SIM.break.halfWidth, 6);
  });

  it('spends nothing without a full meter or without a wall in reach', () => {
    const round = new Round(field, 2);
    run(round, 0.1);
    round.riders[0]!.charge = 0.9;
    expect(ofType(round.step([press({ brk: true })]), 'breakRefused')[0]?.reason).toBe('charge');
    round.step([]);
    round.riders[0]!.charge = 1;
    expect(ofType(round.step([press({ brk: true })]), 'breakRefused')[0]?.reason).toBe('noWall');
    expect(round.riders[0]!.charge).toBe(1);
  });

  it('always gets you through what it fires at, or refuses', () => {
    let fired = 0;
    for (const degrees of [15, 20, 30, 45, 60, 90])
      for (let ahead = 30; ahead <= 260; ahead += 10) {
        const round = new Round(field, 2);
        const a = (degrees * Math.PI) / 180;
        run(round, 0.1);
        const x = round.riders[0]!.x + SIM.rider.length + ahead;
        const [dx, dy] = [Math.cos(a) * 700, Math.sin(a) * 700];
        addWall(round, 1, x - dx, 1000 - dy, x + dx, 1000 + dy);
        round.riders[0]!.charge = 1;
        const first = round.step([press({ brk: true })]);
        if (ofType(first, 'break').length === 0) continue;
        fired++;
        const crashes = ofType([...first, ...run(round, 2.5)], 'crash');
        // At a shallow angle a wall this close is already touching the side of the cycle.
        if (first.some((e) => e.type === 'crash')) continue;
        expect(crashes, `${degrees} degrees, ${ahead} ahead`).toEqual([]);
      }
    expect(fired).toBeGreaterThan(40);
  });

  it('clears away tiny scraps', () => {
    const round = new Round(field, 2);
    // This wall pokes only 6 units out of the lane.
    addWall(round, 1, 1150, 1000, 1150, 1000 + SIM.break.halfWidth + 6);
    run(round, 0.1);
    round.riders[0]!.charge = 1;
    round.step([press({ brk: true })]);
    expect(round.walls.runs(1).filter((r) => r[0]!.s0 < 0)).toHaveLength(0);
  });

  it('leaves no scrap when a rider pinches or crashes right after losing their wall', () => {
    for (const end of ['pinch', 'crash']) {
      const round = new Round(field, 2);
      run(round, 1);
      const r = round.riders[0]!;
      round.walls.cutLane(r.x, r.y, Math.PI, 600, SIM.break.halfWidth);
      run(round, 0.04);
      expect(round.walls.runs(0), end).toHaveLength(1);
      const cuts = round.walls.cuts.length;
      if (end === 'crash') addWall(round, 1, r.x + 70, 900, r.x + 70, 1100);
      round.step([press({ pinch: end === 'pinch' })]);
      expect(r.alive).toBe(end === 'pinch');
      expect(round.walls.runs(0), end).toHaveLength(0);
      expect(round.walls.cuts).toHaveLength(cuts + 1);
    }
  });
});
