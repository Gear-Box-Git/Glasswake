import type { Controller } from '../ai/controller';
import type { MenuAction } from '../input/menu-action';
import { drawCycle } from '../render/cycle';
import { drawPanel } from '../render/hud';
import { drawText, fitText, textWidth } from '../render/lettering';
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
/** Seconds between leaving the pause menu and moving again, to get hands back in place. */
const GET_READY = 0.9;
/** Seconds the last crash stays in view, and late presses are ignored, before the results. */
const LAST_LOOK = 1.6;
const MENU_WIDTH = 520;

/** Plays one match: turns frames into fixed simulation steps and passes events on. */
export class MatchScreen implements Screen {
  private readonly match: Match;
  private readonly controllers: Controller[];
  private readonly renderer: MatchRenderer;
  private readonly humans: number[];
  private owed = 0;
  private hurry = false;
  private readyIn = 0;
  private sinceOver = 0;
  /** The pause or result menu, while one is open. */
  private menu: Menu | null = null;
  private heading = '';

  constructor(
    private readonly app: AppContext,
    private readonly setup: MatchSetup,
  ) {
    const seed = Math.floor(Math.random() * 2 ** 32);
    const { arena, seats, target } = setup;
    this.match = new Match({ arena, riders: seats.length, seed, target });
    this.humans = seats.flatMap((seat, i) => (seat.human ? [i] : []));
    this.controllers = seats.map((seat, i) => seat.createController(seed + i));
    this.renderer = new MatchRenderer(app.stage, this.match, this.humans);
  }

  private get over(): boolean {
    return this.match.phase === 'matchOver';
  }

  private get paused(): boolean {
    return (this.menu !== null && !this.over) || this.readyIn > 0;
  }

  /** The match being ridden, or null while paused. */
  get liveMatch(): Match | null {
    return this.paused ? null : this.match;
  }

  get hidePointer(): boolean {
    return this.menu === null;
  }

  /** Whether only rivals are still riding, so nobody minds the round going faster. */
  private get onlyRivals(): boolean {
    const { phase, round } = this.match;
    return phase === 'riding' && this.humans.every((id) => !round.riders[id]!.alive);
  }

  key(code: string): boolean {
    if (this.over || (code !== 'Escape' && code !== 'KeyP')) return false;
    this.togglePause();
    return true;
  }

  action(action: MenuAction): void {
    if (action === 'pause' && !this.over) this.togglePause();
    else if (this.menu) {
      if (action !== 'back') this.menu.action(action === 'pause' ? 'accept' : action);
      else if (this.over) this.app.go(new TitleScreen(this.app));
      else this.resume();
    } else if (action === 'accept' && this.onlyRivals) this.hurry = true;
  }

  pointer(x: number, y: number, press: boolean): void {
    if (this.menu) this.menu.pointer(x, y, press);
    else if (press) this.action('accept');
  }

  blur(): void {
    this.pauseFor('Paused');
  }

  /** Stop the ride and open the pause menu, with the reason as its heading. */
  pauseFor(reason: string): void {
    if (this.over || this.menu) return;
    this.heading = reason;
    this.menu = new Menu(() => [
      { label: 'Ride on', choose: () => this.resume() },
      { label: 'Start again', choose: () => this.restart() },
      { label: 'Settings', choose: () => this.app.go(new SettingsScreen(this.app, this)) },
      { label: 'Quit to title', choose: () => this.app.go(new TitleScreen(this.app)) },
    ]);
  }

  private togglePause(): void {
    if (this.menu) this.resume();
    else this.pauseFor('Paused');
  }

  private resume(): void {
    this.menu = null;
    this.readyIn = this.match.phase === 'riding' ? GET_READY : 0;
    // Keys tapped while paused are not meant for the ride.
    this.app.keyboard.endStep();
  }

  private restart(): void {
    this.app.go(new MatchScreen(this.app, this.setup));
  }

  private showResults(): void {
    this.heading = `${PLAYERS[this.match.winner!]!.name} wins`;
    this.menu = new Menu(() => [
      { label: 'Ride again', choose: () => this.restart() },
      { label: 'Change setup', choose: () => this.app.go(new SetupScreen(this.app)) },
      { label: 'Title', choose: () => this.app.go(new TitleScreen(this.app)) },
    ]);
  }

  frame(dt: number): void {
    const { match } = this;
    if (this.readyIn > 0 && !this.menu) {
      this.readyIn -= dt;
      if (this.readyIn <= 0) this.app.keyboard.endStep();
    } else if (!this.paused) this.advance(dt);
    if (this.over && !this.menu) {
      this.sinceOver += dt;
      if (this.sinceOver >= LAST_LOOK) this.showResults();
    }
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
      this.renderer.handle(events);
      this.app.sound.handle(events);
      if (this.hurry && match.phase !== 'riding') {
        this.hurry = false;
        this.owed = 0;
      }
    }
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
    const { winner } = this.match;
    drawText(ctx, this.heading, width / 2, y + 48, {
      size: fitText(this.heading, 46, w - 60),
      colour: winner === null ? COLOURS.text : PLAYERS[winner]!.colour,
      align: 'centre',
    });
    if (this.over) this.drawScores(width / 2, y + 160);
    menu.draw(ctx, x + 40, y + 130 + scores, MENU_WIDTH);
  }

  private drawScores(middle: number, y: number): void {
    const { ctx } = this.app.stage;
    const { scores } = this.match;
    scores.forEach((score, i) => {
      const x = middle + (i - (scores.length - 1) / 2) * 130;
      const { colour } = PLAYERS[i]!;
      drawCycle(ctx, x - (SIM.rider.length * 1.1) / 2, y, 0, colour, 1.1);
      drawText(ctx, String(score), x, y + 34, { size: 30, colour: COLOURS.text, align: 'centre' });
    });
  }

  /** A line beside the clock, clear of the arena. */
  private drawNote(): void {
    let text = '';
    if (this.readyIn > 0) text = 'Get ready';
    else if (this.hurry) text = 'Speeding up';
    else if (this.onlyRivals) text = 'Enter to speed up';
    if (!text) return;
    const { ctx } = this.app.stage;
    drawText(ctx, text, 1540, 28, { size: 22, colour: COLOURS.text, align: 'right' });
  }

  private drawMessage(): void {
    const { match } = this;
    if (match.phase === 'riding') return;
    if (match.phase === 'countdown') {
      const count = Math.ceil((match.timer / SIM.match.countdown) * 3);
      this.message(String(count), `ROUND ${match.roundNumber}`);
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
