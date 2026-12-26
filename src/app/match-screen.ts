import type { Controller } from '../ai/controller';
import type { Pad } from '../input/gamepad';
import type { MenuAction } from '../input/menu-action';
import { type PadPlayer, returnPads, rumble } from '../input/pad-player';
import { drawCycle } from '../render/cycle';
import { drawPanel } from '../render/hud';
import { drawText, fitText, textWidth } from '../render/lettering';
import { DEFAULT_OPTIONS, type RenderOptions } from '../render/options';
import { COLOURS, PLAYERS } from '../render/palette';
import { MatchRenderer } from '../render/renderer';
import { STAGE } from '../render/view';
import type { ArenaDef } from '../sim/arena';
import { SIM } from '../sim/config';
import { Match } from '../sim/match';
import { Menu } from './menu';
import type { AppContext, Screen } from './screen';
import type { Seat } from './seats';
import { SettingsScreen } from './settings-screen';
import { SetupScreen } from './setup-screen';
import { TitleScreen } from './title-screen';

export interface MatchSetup {
  arena: ArenaDef;
  /** Two to four. The position in the list is the rider's id, and so its colour. */
  seats: readonly Seat[];
  /** Round wins needed. Defaults to 3. */
  target?: number;
}

/** How much faster the rest of a round goes once only rivals are left and someone asks. */
const HURRY = 5;
/** Seconds the last crash stays in view before the results. */
const LAST_LOOK = 1.6;
/**
 * Riding and menus share buttons. For this many seconds after riding stops, presses that may have
 * been meant for the ride are ignored.
 */
const SETTLE = 0.8;
const SQUEEZE = 0.2;
/** Seconds between the numbers when counting down to riding. */
const COUNT = 0.8;
const MENU_WIDTH = 520;

/** Plays one match: turns frames into fixed simulation steps and passes events on. */
export class MatchScreen implements Screen {
  private readonly match: Match;
  private readonly controllers: Controller[];
  private readonly renderer: MatchRenderer;
  readonly humans: readonly number[];
  /** The renderer reads this every frame, so settings changed while paused show at once. */
  private readonly look: RenderOptions = { ...DEFAULT_OPTIONS };
  private owed = 0;
  private hurry = false;
  /** Seconds until riding on after a pause. */
  private readyIn = 0;
  /** Seconds left before the results open. */
  private lastLook = LAST_LOOK;
  /** The pause or result menu, while one is open. */
  private menu: Menu | null = null;
  /** Seconds left of ignoring gamepads, and of ignoring everyone. */
  private settlePads = 0;
  private settleAll = 0;
  private couldHurry = false;

  /** Who rides each cycle with a gamepad. */
  private readonly padPlayers: (PadPlayer | undefined)[];
  /** The pause menu opened by itself for a lost gamepad, and closes when it is back. */
  private waiting = false;
  /** Players whose gamepad stays lost, because someone chose to ride on without it. */
  private readonly excused = new Set<PadPlayer>();
  /** Gamepads handed to waiting players since the last frame. */
  private given: Pad[] = [];

  constructor(
    private readonly app: AppContext,
    private readonly setup: MatchSetup,
  ) {
    const seed = Math.floor(Math.random() * 2 ** 32);
    const { arena, seats, target } = setup;
    this.match = new Match({ arena, riders: seats.length, seed, target });
    this.humans = seats.flatMap((seat, i) => (seat.human ? [i] : []));
    this.padPlayers = seats.map((seat) => seat.pad);
    this.controllers = seats.map((seat, i) => seat.createController(seed + i));
    this.renderer = new MatchRenderer(app.stage, this.match, this.humans, this.look);
  }

  private get over(): boolean {
    return this.match.phase === 'matchOver';
  }

  /** On hold for any reason: a menu is open, or riding on is being counted down. */
  get paused(): boolean {
    return (this.menu !== null && !this.over) || this.readyIn > 0;
  }

  get liveMatch(): Match {
    return this.match;
  }

  get hidePointer(): boolean {
    return this.menu === null;
  }

  /** Whether only rivals are still riding, so nobody minds the round going faster. */
  private get onlyRivals(): boolean {
    const { phase, round } = this.match;
    return phase === 'riding' && this.humans.every((id) => !round.riders[id]!.alive);
  }

  /** The pause menu only just opened by itself, so nobody can have meant a press for it. */
  private get surprised(): boolean {
    return this.waiting && this.settleAll > 0;
  }

  key(code: string): boolean {
    if (this.over || (code !== 'Escape' && code !== 'KeyP')) return false;
    if (!this.surprised) this.togglePause();
    return true;
  }

  action(action: MenuAction, pad?: Pad): void {
    this.watchPads();
    // The press that hands a player their gamepad back means only that.
    if (pad && (this.given.includes(pad) || this.settlePads > 0)) return;
    if (this.surprised) return;
    if (action === 'pause' && !this.over) this.togglePause();
    else if (this.settleAll > 0) {
      // Mashing keeps the wait going. A stick still held over must not.
      if (action === 'accept' || action === 'back') this.settleAll = SETTLE;
    } else if (this.menu) {
      if (action === 'back') this.app.sound.menu('back');
      if (action !== 'back') this.menu.action(action === 'pause' ? 'accept' : action);
      else if (this.over) this.app.go(new TitleScreen(this.app));
      else this.resume();
    } else if (action === 'accept' && this.onlyRivals && !this.paused) this.hurry = true;
  }

  pointer(x: number, y: number, press: boolean): void {
    if (this.menu) this.menu.pointer(x, y, press);
    else if (press) this.action('accept');
  }

  blur(): void {
    // Riding on by itself would leave everyone crashing while they look at another window.
    this.waiting = false;
    this.pause();
  }

  private pause(): void {
    if (this.over || this.menu) return;
    this.settlePads = SETTLE;
    this.readyIn = 0;
    this.menu = new Menu(
      () => [
        {
          label:
            ['Ride on', 'Ride on without it'][this.lostPlayers.length] ?? 'Ride on without them',
          choose: () => this.resume(),
        },
        { label: 'Start again', choose: () => this.restart() },
        { label: 'Settings', choose: () => this.app.go(new SettingsScreen(this.app, this)) },
        { label: 'Quit to title', choose: () => this.app.go(new TitleScreen(this.app)) },
      ],
      this.app.sound,
    );
  }

  private togglePause(): void {
    if (this.menu) this.resume();
    else this.pause();
  }

  private resume(): void {
    for (const p of this.padPlayers) if (p?.lost) this.excused.add(p);
    this.rideOnIn(SIM.match.resume);
  }

  private rideOnIn(seconds: number): void {
    this.menu = null;
    this.waiting = false;
    // Two buttons squeezed together must not ride on and pause again.
    this.settlePads = SQUEEZE;
    this.readyIn = seconds;
  }

  /** Presses made while stopped are not meant for the ride. */
  private dropPresses(): void {
    this.app.keyboard.endStep();
    this.app.gamepads.hush();
  }

  /** Stop for a lost gamepad and carry on when it is back. */
  private watchPads(): void {
    const players = this.padPlayers.filter((p) => p !== undefined);
    this.given.push(...returnPads(players, this.app.gamepads.pads));
    for (const p of players) if (!p.lost) this.excused.delete(p);
    if (this.over) return;
    const lost = this.lostPlayers.length > 0;
    if (lost && !this.menu) {
      this.pause();
      this.waiting = true;
      this.settleAll = SETTLE;
    } else if (!lost && this.waiting) this.rideOnIn(SIM.match.rejoin);
  }

  /** The riders whose lost gamepads the match is waiting for. */
  private get lostPlayers(): number[] {
    return this.padPlayers.flatMap((p, i) => (p?.lost && !this.excused.has(p) ? [i] : []));
  }

  private restart(): void {
    this.app.go(new MatchScreen(this.app, this.setup));
  }

  private showResults(): void {
    this.menu = new Menu(
      () => [
        { label: 'Ride again', choose: () => this.restart() },
        { label: 'Change setup', choose: () => this.app.go(new SetupScreen(this.app)) },
        { label: 'Title', choose: () => this.app.go(new TitleScreen(this.app)) },
      ],
      this.app.sound,
    );
  }

  frame(dt: number): void {
    const { match } = this;
    this.watchPads();
    this.given = [];
    this.settlePads = Math.max(0, this.settlePads - dt);
    this.settleAll = Math.max(0, this.settleAll - dt);
    if (this.readyIn > 0) {
      this.readyIn = Math.max(0, this.readyIn - dt);
      if (this.readyIn === 0) this.dropPresses();
    } else if (!this.paused) this.advance(dt);

    // Whoever just went out may still be pressing Pinch or Break.
    if (this.onlyRivals && !this.couldHurry && this.humans.length > 0) this.settleAll = SETTLE;
    this.couldHurry = this.onlyRivals;
    if (this.over && !this.menu) {
      if (this.lastLook === LAST_LOOK) this.settleAll = SETTLE;
      this.lastLook -= dt;
      if (this.lastLook <= 0) this.showResults();
    }

    const { marks, reducedMotion } = this.app.settings.value;
    Object.assign(this.look, { marks, reducedMotion });
    const moving = match.phase === 'riding' && !this.paused;
    this.renderer.draw(moving ? this.owed / SIM.dt : 1, this.paused ? 0 : dt);
    if (this.menu) this.drawMenu(this.menu);
    else {
      this.drawMessage();
      this.drawNote();
    }
  }

  private advance(dt: number): void {
    const { match } = this;
    this.owed += dt * (this.hurry ? HURRY : 1);
    for (; this.owed >= SIM.dt; this.owed -= SIM.dt) {
      const riding = match.phase === 'riding';
      const inputs = riding ? this.controllers.map((c, i) => c.think(match.round, i)) : [];
      const events = match.step(inputs);
      this.app.keyboard.endStep();
      this.app.gamepads.endStep();
      this.renderer.handle(events);
      rumble(events, this.padPlayers);
      this.app.sound.handle(events);
      if (this.hurry && match.phase !== 'riding') {
        this.hurry = false;
        this.owed = 0;
      }
    }
  }

  /** What the open menu is for, and the colour of the rider it is about. */
  private get heading(): { text: string; colour: string } {
    const lost = this.lostPlayers;
    const rider = this.over ? this.match.winner! : lost[0];
    if (rider === undefined) return { text: 'Paused', colour: COLOURS.text };
    if (!this.over && lost.length > 1)
      return { text: `${lost.length} controllers lost`, colour: COLOURS.text };
    const { name, colour } = PLAYERS[rider]!;
    return { text: this.over ? `${name} wins` : `${name}: controller lost`, colour };
  }

  private drawMenu(menu: Menu): void {
    const { stage } = this.app;
    const { ctx } = stage;
    const { width, height } = stage.beginMenu();
    const scores = this.over ? 120 : 0;
    const w = MENU_WIDTH + 80;
    const h = menu.height + scores + 170;
    const x = (width - w) / 2;
    const y = (height - h) / 2;
    drawPanel(ctx, x, y, w, h);
    const { text, colour } = this.heading;
    const size = fitText(text, 46, w - 60);
    drawText(ctx, text, width / 2, y + 71 - size / 2, { size, colour, align: 'centre' });
    if (!this.over && this.lostPlayers.length > 0) {
      const help = 'Plug it in, or press a button on another';
      const small = {
        size: fitText(help, 17, w - 60),
        colour: COLOURS.text,
        align: 'centre',
      } as const;
      drawText(ctx, help, width / 2, y + 99, small);
    }
    if (this.over) this.drawScores(width / 2, y + 160);
    menu.draw(ctx, x + 40, y + 130 + scores, MENU_WIDTH);
  }

  private drawScores(middle: number, y: number): void {
    const { ctx } = this.app.stage;
    const { scores } = this.match;
    scores.forEach((score, i) => {
      const x = middle + (i - (scores.length - 1) / 2) * 130;
      drawCycle(ctx, x - (SIM.rider.length * 1.1) / 2, y, 0, i, {
        size: 1.1,
        marks: this.look.marks,
      });
      drawText(ctx, String(score), x, y + 34, { size: 30, colour: COLOURS.text, align: 'centre' });
    });
  }

  /** A line beside the clock, clear of the arena. */
  private drawNote(): void {
    let text = '';
    if (this.readyIn > 0) this.count('Riding on', this.readyIn);
    else if (this.hurry) text = 'Speeding up';
    else if (this.onlyRivals)
      text = this.padPlayers.some((p) => p)
        ? 'Enter or bottom button to speed up'
        : 'Enter to speed up';
    if (!text) return;
    const { ctx } = this.app.stage;
    drawText(ctx, text, 1540, 28, {
      size: fitText(text, 22, 640),
      colour: COLOURS.text,
      align: 'right',
    });
  }

  private drawMessage(): void {
    const { match } = this;
    if (match.phase === 'riding') return;
    if (match.phase === 'countdown') {
      if (this.readyIn > 0) return;
      this.count(`Round ${match.roundNumber}`, match.timer);
      return;
    }
    const { winner } = match.round;
    const name = winner === null ? '' : PLAYERS[winner]!.name;
    const colour = winner === null ? COLOURS.text : PLAYERS[winner]!.colour;
    if (match.phase === 'matchOver')
      this.message(`${name} WINS THE MATCH`, `FIRST TO ${match.target}`, colour, 110);
    else if (winner === null) this.message('DRAW', 'NOBODY SCORES', COLOURS.text, 110);
    else this.message(`${name} WINS THE ROUND`, `FIRST TO ${match.target}`, colour, 110);
  }

  /** Counts down above the arena, so nothing covers the riders or the walls between them. */
  private count(what: string, seconds: number): void {
    const { ctx } = this.app.stage;
    const text = `${what} in ${Math.ceil(seconds / COUNT)}`;
    drawPanel(ctx, 40, 10, textWidth(text, 28) + 48, 56);
    drawText(ctx, text, 64, 24, { size: 28, colour: COLOURS.text });
  }

  /** Results sit near the top, so the crash that decided the round stays in view. */
  private message(big: string, small: string, colour: string = COLOURS.text, y = 350): void {
    const { ctx } = this.app.stage;
    const w = Math.max(textWidth(big, 54), textWidth(small, 20)) + 90;
    drawPanel(ctx, (STAGE.width - w) / 2, y, w, 170);
    drawText(ctx, big, STAGE.width / 2, y + 34, { size: 54, colour, align: 'centre' });
    drawText(ctx, small, STAGE.width / 2, y + 120, {
      size: 20,
      colour: COLOURS.text,
      align: 'centre',
    });
  }
}
