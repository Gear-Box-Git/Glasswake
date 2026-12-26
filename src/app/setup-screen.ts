import { drawCycle } from '../render/cycle';
import { paintFloor } from '../render/floor';
import { drawText, fitText } from '../render/lettering';
import { PLAYERS } from '../render/palette';
import type { ArenaDef } from '../sim/arena';
import { ARENAS } from '../sim/arenas';
import { MatchScreen } from './match-screen';
import type { Box, MenuItem } from './menu';
import { MenuScreen } from './menu-screen';
import type { AppContext } from './screen';
import { allChoices, freeChoices, repairPicks } from './seats';
import { TitleScreen } from './title-screen';

/** The next item in a list, going round at either end. */
const step = <T>(list: readonly T[], now: T, by: number): T =>
  list[(list.indexOf(now) + by + list.length) % list.length]!;

const previews = new Map<ArenaDef, HTMLCanvasElement>();
function preview(arena: ArenaDef): HTMLCanvasElement {
  const known = previews.get(arena) ?? paintFloor(arena, 0.5);
  previews.set(arena, known);
  return known;
}

/** Who rides and where. Everything here is remembered for next time. */
export class SetupScreen extends MenuScreen {
  protected readonly title = 'Set up a match';

  constructor(app: AppContext) {
    super(app);
    this.menu.selected = this.items().length - 1;
  }

  private get picks(): string[] {
    const { picks, riders, keys } = this.app.settings.value;
    return repairPicks(picks, riders, allChoices(this.app.keyboard, keys, []));
  }

  private get arena(): ArenaDef {
    return ARENAS.find((a) => a.id === this.app.settings.value.arena) ?? ARENAS[0]!;
  }

  protected items(): MenuItem[] {
    const { settings, keyboard } = this.app;
    const { riders, keys } = settings.value;
    const { picks, arena } = this;
    const all = allChoices(keyboard, keys, picks);
    return [
      {
        label: 'Riders',
        value: String(riders),
        change: (by) => {
          const count = step([2, 3, 4], riders, by);
          settings.set({ riders: count, picks: picks.slice(0, count) });
        },
      },
      ...picks.map((pick, i): MenuItem => {
        const choice = all.find((c) => c.id === pick)!;
        return {
          label: PLAYERS[i]!.name,
          value: choice.label,
          hint: choice.seat.human
            ? 'Keys are left, right, pinch, break'
            : 'Left or right to give this cycle to someone',
          draw: (ctx, box, ink) => this.rider(ctx, i, box, ink),
          change: (by) => {
            const next = step(freeChoices(all, picks, i), choice, by);
            settings.set({ picks: picks.map((p, j) => (j === i ? next.id : p)) });
          },
        };
      }),
      {
        label: 'Arena',
        height: 196,
        draw: (ctx, box, ink) => {
          const w = box.w * 0.36 - 40;
          const size = fitText(arena.name, 24, w);
          drawText(ctx, 'Arena', box.x + 26, box.y + 58, { size: 18, colour: ink });
          drawText(ctx, arena.name, box.x + 26, box.y + 98, { size, colour: ink });
        },
        drawValue: (ctx, box) => {
          const h = box.h - 20;
          const w = (h * 16) / 9;
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(box.x + (box.w - w) / 2, box.y + 10, w, h, 8);
          ctx.clip();
          ctx.drawImage(preview(arena), box.x + (box.w - w) / 2, box.y + 10, w, h);
          ctx.restore();
        },
        change: (by) => settings.set({ arena: step(ARENAS, arena, by).id }),
      },
      { label: 'Start', hint: 'First to 3 rounds wins the match', choose: () => this.start() },
    ];
  }

  private rider(ctx: CanvasRenderingContext2D, i: number, box: Box, ink: string): void {
    const { name, colour } = PLAYERS[i]!;
    const middle = box.y + box.h / 2;
    drawCycle(ctx, box.x + 32, middle, 0, colour, 1.1);
    drawText(ctx, name, box.x + 134, middle - 12, { size: 24, colour: ink });
  }

  private start(): void {
    const { app, picks, arena } = this;
    // Saved so that a pick swapped for a missing device stays as it was shown.
    app.settings.set({ picks, arena: arena.id });
    const all = allChoices(app.keyboard, app.settings.value.keys, picks);
    const seats = picks.map((p) => all.find((c) => c.id === p)!.seat);
    app.go(new MatchScreen(app, { arena, seats }));
  }

  protected override back(): void {
    this.app.go(new TitleScreen(this.app));
  }
}
