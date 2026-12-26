import type { Controller } from '../ai/controller';
import type { Pad } from '../input/gamepad';
import type { MenuAction } from '../input/menu-action';
import { type PadPlayer, returnPads, rumble } from '../input/pad-player';
import { drawPanel } from '../render/hud';
import { drawText, textWidth } from '../render/lettering';
import { COLOURS, PLAYERS } from '../render/palette';
import { MatchRenderer } from '../render/renderer';
import { STAGE } from '../render/view';
import type { ArenaDef } from '../sim/arena';
import { SIM } from '../sim/config';
import { Match } from '../sim/match';
import type { AppContext, Screen } from './screen';
import type { Seat } from './seats';
import { TitleScreen } from './title-screen';

/**
 * Pinch and Break share buttons with menus. For this many seconds after the ride stops, gamepads are
 * ignored, so a press meant for the ride cannot quit, restart or ride on without someone.
 */
const SETTLE = 0.8;

export interface MatchSetup {
  arena: ArenaDef;
  /** Two to four. The position in the list is the rider's id, and so its colour. */
  seats: readonly Seat[];
  /** Round wins needed. Defaults to 3. */
  target?: number;
}

/** Plays one match: turns frames into fixed simulation steps and passes events on. */
export class MatchScreen implements Screen {
  private readonly match: Match;
  private readonly controllers: Controller[];
  private readonly renderer: MatchRenderer;
  private readonly humans: number[];
  private owed = 0;
  private paused = false;
  /** Who rides each cycle with a gamepad. */
  private readonly padPlayers: (PadPlayer | undefined)[];
  /** Stopped until a lost gamepad is back. */
  private waiting = false;
  /** Players whose gamepad stays lost, because someone chose to ride on without it. */
  private readonly excused = new Set<PadPlayer>();
  /** Seconds left of ignoring gamepads. */
  private settle = 0;
  /** Gamepads handed to waiting players since the last frame. */
  private given: Pad[] = [];
  /** Seconds until riding on, once every lost gamepad is back. */
  private rejoin = 0;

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
    this.renderer = new MatchRenderer(app.stage, this.match, this.humans);
  }

  /** The match being ridden, or null while paused. */
  get liveMatch(): Match | null {
    return this.stopped ? null : this.match;
  }

  private get stopped(): boolean {
    return this.paused || this.waiting || this.rejoin > 0;
  }

  key(code: string): void {
    const { app, match } = this;
    if (match.phase === 'matchOver') {
      if (code === 'Enter') app.go(new MatchScreen(app, this.setup));
      if (code === 'Escape') app.go(new TitleScreen(app));
    } else if (code === 'Escape' || code === 'KeyP') this.togglePause();
    else if ((this.paused || this.waiting) && code === 'KeyQ') app.go(new TitleScreen(app));
  }

  action(action: MenuAction, pad?: Pad): void {
    const { app, match } = this;
    this.watchPads();
    // The press that hands a player their gamepad back means only that.
    if (pad && this.given.includes(pad)) return;
    if (pad && (this.settle > 0 || this.rejoin > 0)) return;
    if (match.phase === 'matchOver') {
      if (action === 'accept') app.go(new MatchScreen(app, this.setup));
      if (action === 'back') app.go(new TitleScreen(app));
    } else if (action === 'pause') this.togglePause();
    else if (this.paused && action === 'back') app.go(new TitleScreen(app));
  }

  private togglePause(): void {
    this.setPaused(!(this.paused || this.waiting));
  }

  /** Stop for a lost gamepad and carry on when it is back. */
  private watchPads(): void {
    const players = this.padPlayers.filter((p) => p !== undefined);
    this.given.push(...returnPads(players, this.app.gamepads.pads));
    for (const p of players) if (!p.lost) this.excused.delete(p);
    if (this.match.phase === 'matchOver') return;
    const waiting = this.lostPlayer !== undefined;
    if (this.waiting && !waiting && !this.paused) this.rejoin = SIM.match.rejoin;
    if (waiting) this.rejoin = 0;
    if (waiting && !this.waiting) this.settle = SETTLE;
    this.waiting = waiting;
  }

  /** The first rider whose lost gamepad the match is waiting for. */
  private get lostPlayer(): number | undefined {
    const i = this.padPlayers.findIndex((p) => p?.lost && !this.excused.has(p));
    return i < 0 ? undefined : i;
  }

  private setPaused(paused: boolean): void {
    this.paused = paused;
    this.rejoin = 0;
    this.settle = paused ? SETTLE : 0;
    if (!paused) {
      this.waiting = false;
      for (const p of this.padPlayers) if (p?.lost) this.excused.add(p);
    }
    this.dropPresses();
  }

  /** Buttons pressed while stopped are not meant for the ride. */
  private dropPresses(): void {
    this.app.keyboard.endStep();
    this.app.gamepads.hush();
  }

  blur(): void {
    if (this.match.phase !== 'matchOver') this.setPaused(true);
  }

  frame(dt: number): void {
    const { match } = this;
    this.watchPads();
    this.given = [];
    this.settle = Math.max(0, this.settle - dt);
    if (this.rejoin > 0) {
      this.rejoin = Math.max(0, this.rejoin - dt);
      if (this.rejoin === 0) this.dropPresses();
    } else if (!this.stopped) {
      this.owed += dt;
      for (; this.owed >= SIM.dt; this.owed -= SIM.dt) {
        const riding = match.phase === 'riding';
        const inputs = riding ? this.controllers.map((c, i) => c.think(match.round, i)) : [];
        const events = match.step(inputs);
        this.app.keyboard.endStep();
        this.app.gamepads.endStep();
        this.renderer.handle(events);
        rumble(events, this.padPlayers);
        if (events.some((e) => e.type === 'matchOver')) this.settle = SETTLE;
        this.app.sound.handle(events);
      }
    }
    const moving = match.phase === 'riding' && !this.stopped;
    this.renderer.draw(moving ? this.owed / SIM.dt : 1, this.stopped ? 0 : dt);
    this.drawMessage();
  }

  private drawMessage(): void {
    const { match } = this;
    const pads = this.padPlayers.some((p) => p);
    const lost = this.lostPlayer;
    if (this.waiting && lost !== undefined) {
      const { name, colour } = PLAYERS[lost]!;
      const help = 'PLUG IT IN AND PRESS A BUTTON. START OR P RIDES ON WITHOUT IT';
      this.message(`${name}: CONTROLLER LOST`, help, colour);
      return;
    }
    if (this.paused) {
      const help = 'P TO RIDE ON, Q TO QUIT';
      this.message('PAUSED', pads ? 'START OR P TO RIDE ON, RIGHT FACE BUTTON OR Q TO QUIT' : help);
      return;
    }
    if (this.rejoin > 0) {
      this.rejoinCount();
      return;
    }
    if (match.phase === 'riding') return;
    if (match.phase === 'countdown') {
      const count = Math.ceil((match.timer / SIM.match.countdown) * 3);
      this.message(String(count), `ROUND ${match.roundNumber}`);
      return;
    }
    const { winner } = match.round;
    const name = winner === null ? '' : PLAYERS[winner]!.name;
    const colour = winner === null ? COLOURS.text : PLAYERS[winner]!.colour;
    const again = pads
      ? 'BOTTOM FACE BUTTON OR ENTER TO RIDE AGAIN, RIGHT OR ESC FOR TITLE'
      : 'ENTER TO RIDE AGAIN, ESC FOR TITLE';
    if (match.phase === 'matchOver') this.message(`${name} WINS THE MATCH`, again, colour, 110);
    else if (winner === null) this.message('DRAW', 'NOBODY SCORES', COLOURS.text, 110);
    else this.message(`${name} WINS THE ROUND`, `FIRST TO ${match.target}`, colour, 110);
  }

  /** Sits above the arena, so everyone can see the walls they are about to ride between. */
  private rejoinCount(): void {
    const { ctx } = this.app.stage;
    const text = `RIDING ON IN ${Math.ceil((this.rejoin / SIM.match.rejoin) * 3)}`;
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
