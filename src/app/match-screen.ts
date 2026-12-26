import { BasicBot } from '../ai/basic-bot';
import type { Controller } from '../ai/controller';
import { KEY_LAYOUTS, KeyboardController } from '../input/keyboard';
import { drawPanel } from '../render/hud';
import { drawText, textWidth } from '../render/lettering';
import { COLOURS, PLAYERS } from '../render/palette';
import { MatchRenderer } from '../render/renderer';
import { STAGE } from '../render/view';
import type { ArenaDef } from '../sim/arena';
import { SIM } from '../sim/config';
import { Match } from '../sim/match';
import type { AppContext, Screen } from './screen';
import { TitleScreen } from './title-screen';

export interface MatchSetup {
  arena: ArenaDef;
  /** Riders 0 up to this number are people; the rest are computer rivals. 0 is just to watch. */
  humans: number;
  riders: number;
}

/** Plays one match: turns frames into fixed simulation steps and passes events on. */
export class MatchScreen implements Screen {
  private readonly match: Match;
  private readonly controllers: Controller[];
  private readonly renderer: MatchRenderer;
  private readonly humans: number[];
  private owed = 0;
  private paused = false;

  constructor(
    private readonly app: AppContext,
    private readonly setup: MatchSetup,
  ) {
    const seed = Math.floor(Math.random() * 2 ** 32);
    this.match = new Match({ arena: setup.arena, riders: setup.riders, seed });
    this.humans = Array.from({ length: setup.humans }, (_, i) => i);
    this.controllers = Array.from({ length: setup.riders }, (_, i) => {
      if (i >= setup.humans) return new BasicBot(seed + i);
      const layouts = setup.humans === 1 ? KEY_LAYOUTS.slice(0, 2) : [KEY_LAYOUTS[i]!];
      return new KeyboardController(app.keyboard, layouts);
    });
    this.renderer = new MatchRenderer(app.stage, this.match, this.humans);
  }

  key(code: string): void {
    const { app, match } = this;
    if (match.phase === 'matchOver') {
      if (code === 'Enter') app.go(new MatchScreen(app, this.setup));
      if (code === 'Escape') app.go(new TitleScreen(app));
    } else if (code === 'Escape' || code === 'KeyP') this.paused = !this.paused;
    else if (this.paused && code === 'KeyQ') app.go(new TitleScreen(app));
  }

  blur(): void {
    if (this.match.phase !== 'matchOver') this.paused = true;
  }

  frame(dt: number): void {
    const { match } = this;
    if (!this.paused) {
      this.owed += dt;
      for (; this.owed >= SIM.dt; this.owed -= SIM.dt) {
        const riding = match.phase === 'riding';
        const inputs = riding ? this.controllers.map((c, i) => c.think(match.round, i)) : [];
        const events = match.step(inputs);
        this.renderer.handle(events);
        this.app.sound.handle(events);
      }
    }
    this.app.sound.update(this.paused ? null : match, dt);
    const moving = match.phase === 'riding' && !this.paused;
    this.renderer.draw(moving ? this.owed / SIM.dt : 1, this.paused ? 0 : dt);
    this.drawMessage();
  }

  private drawMessage(): void {
    const { match } = this;
    if (this.paused) {
      this.message('PAUSED', 'P TO RIDE ON, Q TO QUIT');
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
    if (match.phase === 'matchOver')
      this.message(`${name} WINS THE MATCH`, 'ENTER TO RIDE AGAIN, ESC FOR TITLE', colour, 110);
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
