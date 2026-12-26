import { DEFAULT_VOLUMES } from '../audio/sound';
import { KEY_LAYOUTS, type KeyLayout } from '../input/keyboard';

/** Everything the game remembers between sessions. */
export interface Settings {
  /** Slider positions, 0 to 1. */
  effects: number;
  music: number;
  muted: boolean;
  /** A different mark on every cycle and wall. */
  marks: boolean;
  reducedMotion: boolean;
  fullScreen: boolean;
  rumble: boolean;
  /** Four sets of keys. No key is in them twice. */
  keys: readonly KeyLayout[];
  /** The last match set up. Picks are checked when used, since gamepads come and go. */
  riders: number;
  picks: readonly string[];
  arena: string;
}

export const DEFAULTS: Settings = {
  ...DEFAULT_VOLUMES,
  marks: false,
  reducedMotion: false,
  fullScreen: false,
  rumble: true,
  keys: KEY_LAYOUTS,
  riders: 4,
  picks: [],
  arena: '',
};

export type KeyRole = keyof KeyLayout;
export const KEY_ROLES: readonly KeyRole[] = ['left', 'right', 'pinch', 'brk'];

/** Keys that pause, belong to the browser or system, or turn others into shortcuts. */
const RESERVED = /^(Escape|KeyP|F\d+|Tab|CapsLock|ContextMenu|PrintScreen|(Alt|Control|Meta).*|)$/;

export const canBind = (code: string): boolean => !RESERVED.test(code);

/** Give a key a job. If it had one already, that job takes the old key, so none is ever shared. */
export function bindKey(
  keys: readonly KeyLayout[],
  set: number,
  role: KeyRole,
  code: string,
): KeyLayout[] {
  const old = keys[set]![role];
  const next = keys.map((l) => {
    const copy = { ...l };
    for (const r of KEY_ROLES) if (copy[r] === code) copy[r] = old;
    return copy;
  });
  next[set]![role] = code;
  return next;
}

function readKeys(raw: unknown): readonly KeyLayout[] {
  if (!Array.isArray(raw) || raw.length !== KEY_LAYOUTS.length) return KEY_LAYOUTS;
  const keys = raw.map((l) => ({
    left: l?.left,
    right: l?.right,
    pinch: l?.pinch,
    brk: l?.brk,
  }));
  const codes = keys.flatMap((l) => Object.values(l));
  const good = codes.every((c) => typeof c === 'string' && canBind(c));
  return good && new Set(codes).size === codes.length ? keys : KEY_LAYOUTS;
}

/** Make safe settings out of whatever was stored, keeping every part that makes sense. */
export function readSettings(raw: unknown, defaults: Settings = DEFAULTS): Settings {
  const from = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const flag = (k: 'muted' | 'marks' | 'reducedMotion' | 'fullScreen' | 'rumble') =>
    typeof from[k] === 'boolean' ? from[k] : defaults[k];
  const level = (k: 'effects' | 'music') => {
    const v = from[k];
    return typeof v === 'number' && v >= 0 && v <= 1 ? v : defaults[k];
  };
  const { riders, picks, arena } = from;
  return {
    effects: level('effects'),
    music: level('music'),
    muted: flag('muted'),
    marks: flag('marks'),
    reducedMotion: flag('reducedMotion'),
    fullScreen: flag('fullScreen'),
    rumble: flag('rumble'),
    keys: readKeys(from.keys),
    riders: riders === 2 || riders === 3 || riders === 4 ? riders : defaults.riders,
    picks: Array.isArray(picks) ? picks.filter((p) => typeof p === 'string') : defaults.picks,
    arena: typeof arena === 'string' ? arena : defaults.arena,
  };
}

const KEY = 'glasswake';

/** The current settings. Every change is saved at once and passed to whoever listens. */
export class SettingsStore {
  value: Settings;
  /** Only what the player has chosen is stored, so everything else follows its default. */
  private saved: Partial<Settings> = {};
  onChange: (value: Settings) => void = () => {};

  constructor(
    private readonly storage: Pick<Storage, 'getItem' | 'setItem'> | null,
    defaults: Settings = DEFAULTS,
  ) {
    try {
      const raw: unknown = JSON.parse(storage?.getItem(KEY) ?? 'null');
      if (typeof raw === 'object' && raw !== null) this.saved = raw;
    } catch {
      // Unreadable settings are the same as none.
    }
    this.value = readSettings(this.saved, defaults);
  }

  set(change: Partial<Settings>): void {
    this.value = { ...this.value, ...change };
    this.saved = { ...this.saved, ...change };
    try {
      this.storage?.setItem(KEY, JSON.stringify(this.saved));
    } catch {
      // Storage can be full or forbidden. The settings still hold until the game closes.
    }
    this.onChange(this.value);
  }
}
