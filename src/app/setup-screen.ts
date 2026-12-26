import type { Pad } from '../input/gamepad';
import type { MenuAction } from '../input/menu-action';
import { drawCycle } from '../render/cycle';
import { drawEdge, paintFloor } from '../render/floor';
import { drawText, fitText } from '../render/lettering';
import { PLAYERS } from '../render/palette';
import type { ArenaDef } from '../sim/arena';
import { ARENAS } from '../sim/arenas';
import { SIM } from '../sim/config';
import { MatchScreen } from './match-screen';
import type { Box, MenuItem } from './menu';
import { MenuScreen } from './menu-screen';
import type { AppContext } from './screen';
import { allChoices, freeChoices, padId, repairPicks } from './seats';
import { TitleScreen } from './title-screen';

/** The next item in a list, going round at either end. */
const step = <T>(list: readonly T[], now: T, by: number): T =>
  list[(list.indexOf(now) + by + list.length) % list.length]!;

const previews = new Map<ArenaDef, HTMLCanvasElement>();
function preview(arena: ArenaDef): HTMLCanvasElement {
  const known = previews.get(arena);
  if (known) return known;
  const picture = paintFloor(arena, 0.5);
  drawEdge(picture.getContext('2d')!, arena);
  previews.set(arena, picture);
  return picture;
}

/** Who rides and where. Everything here is remembered for next time. */
export class SetupScreen extends MenuScreen {
  protected readonly title = 'Set up a match';

  /** `pad` is the gamepad that opened this screen. */
  constructor(app: AppContext, pad?: Pad) {
    super(app);
    this.menu.selected = this.items().length - 1;
    if (!pad || this.picks.includes(padId(pad))) return;
    // Someone alone picked up a gamepad, so it takes over from their keys.
    const people = this.picks.filter((p) => !p.startsWith('rival'));
    if (people.length === 1) this.pick(this.picks.indexOf(people[0]!), padId(pad));
    else this.join(pad);
  }

  /** Give a gamepad the first rival's cycle, or add a rider. Does nothing once four people ride. */
  private join(pad: Pad): void {
    const { settings } = this.app;
    const rival = this.picks.findIndex((p) => p.startsWith('rival'));
    const slot = rival < 0 ? this.picks.length : rival;
    if (slot >= PLAYERS.length) return;
    if (rival < 0) settings.set({ riders: slot + 1 });
    this.pick(slot, padId(pad));
  }

  override action(action: MenuAction, pad?: Pad): void {
    // From someone without a cycle, these ask for one. They never start a match without them.
    const asks = action === 'accept' || action === 'pause';
    if (!asks || !pad || this.picks.includes(padId(pad))) super.action(action);
    else {
      this.join(pad);
      this.app.sound.menu('accept');
    }
  }

  private get picks(): string[] {
    const { picks, riders } = this.app.settings.value;
    return repairPicks(picks, riders, allChoices(this.app, []));
  }

  /** Riders beyond the current number keep their picks, in case they come back. */
  private pick(slot: number, id: string): void {
    const { settings } = this.app;
    const picks = this.picks.map((p, i) => (i === slot ? id : p));
    settings.set({ picks: [...picks, ...settings.value.picks.slice(picks.length)] });
  }

  private get arena(): ArenaDef {
    return ARENAS.find((a) => a.id === this.app.settings.value.arena) ?? ARENAS[0]!;
  }

  protected items(): MenuItem[] {
    const { settings, gamepads } = this.app;
    const { riders } = settings.value;
    const { picks, arena } = this;
    const all = allChoices(this.app, picks);
    const joinable =
      gamepads.pads.some((p) => !picks.includes(padId(p))) &&
      (riders < PLAYERS.length || picks.some((p) => p.startsWith('rival')));
    return [
      {
        label: 'Riders',
        value: String(riders),
        change: (by) => settings.set({ riders: step([2, 3, 4], riders, by) }),
      },
      ...picks.map((pick, i): MenuItem => {
        const choice = all.find((c) => c.id === pick)!;
        return {
          label: PLAYERS[i]!.name,
          value: choice.label,
          hint: choice.seat.human
            ? choice.seat.pad
              ? 'Stick steers. Left hand pinches, right hand breaks'
              : 'Keys are left, right, pinch, break'
            : 'Left or right to give this cycle to someone',
          draw: (ctx, box, ink) => this.rider(ctx, i, box, ink),
          change: (by) => this.pick(i, step(freeChoices(all, picks, i), choice, by).id),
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
      {
        label: 'Start',
        hint: joinable
          ? 'Controllers: press the bottom button to join'
          : `First to ${SIM.match.target} rounds wins the match`,
        choose: () => this.start(),
      },
    ];
  }

  private rider(ctx: CanvasRenderingContext2D, i: number, box: Box, ink: string): void {
    const { name } = PLAYERS[i]!;
    const { marks } = this.app.settings.value;
    const middle = box.y + box.h / 2;
    drawCycle(ctx, box.x + 32, middle, 0, i, { size: 1.1, marks });
    drawText(ctx, name, box.x + 134, middle - 12, { size: 24, colour: ink });
  }

  private start(): void {
    const { app, picks, arena } = this;
    const all = allChoices(app, picks);
    const seats = picks.map((p) => all.find((c) => c.id === p)!.seat);
    app.go(new MatchScreen(app, { arena, seats }));
  }

  protected override back(): void {
    this.app.go(new TitleScreen(this.app));
  }
}
