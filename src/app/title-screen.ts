import type { Pad } from '../input/gamepad';
import { KEY_LAYOUTS } from '../input/keyboard';
import type { MenuAction } from '../input/menu-action';
import { drawCycle } from '../render/cycle';
import { drawText } from '../render/lettering';
import { COLOURS, PLAYERS } from '../render/palette';
import { STAGE } from '../render/view';
import { ARENAS } from '../sim/arenas';
import { MatchScreen } from './match-screen';
import type { AppContext, Screen } from './screen';
import { mixedSeats } from './seats';

/** A plain way in, until the real menus exist. */
export class TitleScreen implements Screen {
  private joined: Pad[] = [];

  constructor(private readonly app: AppContext) {}

  action(action: MenuAction, pad?: Pad): void {
    if (!pad) return;
    const joined = this.joined.includes(pad);
    if (action === 'back') this.joined = this.joined.filter((p) => p !== pad);
    if (action === 'accept' && !joined && this.joined.length < 4) this.joined.push(pad);
    if (action === 'pause' && joined) this.ride(0);
  }

  key(code: string): void {
    const humans = /^(?:Digit|Numpad)([0-4])$/.exec(code)?.[1];
    const solo = code === 'Enter' || code === 'Space';
    if (!humans && !solo) return;
    this.ride(Number(humans ?? (this.joined.length > 0 ? 0 : 1)));
  }

  /** `humans` people on the keyboard, and everyone who joined with a gamepad. */
  private ride(humans: number): void {
    const seats = mixedSeats(this.app.keyboard, humans, this.joined);
    this.app.go(new MatchScreen(this.app, { arena: ARENAS[0]!, seats }));
  }

  frame(): void {
    this.joined = this.joined.filter((pad) => pad.connected);
    const { stage } = this.app;
    const { ctx } = stage;
    const middle = STAGE.width / 2;
    stage.begin(COLOURS.floor);
    drawText(ctx, 'GLASSWAKE', middle, 130, {
      size: 120,
      colour: COLOURS.text,
      align: 'centre',
      weight: 1 / 8,
    });
    PLAYERS.forEach((p, i) => {
      const x = 260 + i * 300;
      drawCycle(ctx, x, 350, 0, p.colour, 2.6);
      const { label } = KEY_LAYOUTS[i]!;
      drawText(ctx, label, x + 83, 420, { size: 20, colour: p.colour, align: 'centre' });
    });
    const line = (text: string, y: number, size = 24) =>
      drawText(ctx, text, middle, y, { size, colour: COLOURS.text, align: 'centre' });
    line('PRESS 1, 2, 3 OR 4 FOR THE NUMBER OF PEOPLE PLAYING', 520, 28);
    line('RIVALS FILL THE OTHER CYCLES. PRESS 0 TO WATCH THEM', 570, 20);
    const { length } = this.joined;
    const pads = `${length} CONTROLLER${length === 1 ? '' : 'S'} IN. START TO RIDE`;
    line(length > 0 ? pads : 'CONTROLLERS: PRESS THE BOTTOM BUTTON TO JOIN', 605, 20);
    line('KEYS ARE LEFT, RIGHT, PINCH, BREAK', 660);
    line('PINCH LEAVES A GAP IN YOUR WALL', 705, 20);
    line("YOUR OWN GLOW SPEEDS YOU UP. A RIVAL'S SLOWS YOU DOWN", 740, 20);
    line('RIDE CLOSE TO WALLS TO CHARGE BREAK, THEN SMASH THE WALL AHEAD', 775, 20);
  }
}
