import { describe, expect, it, vi } from 'vitest';
import type { PlayAction } from '../../../src/application/index.js';
import {
  bindInputEvents,
  createInputState,
  DEFAULT_ACTION_TABLE,
  type InputDomEvent,
  type InputEventTarget,
  type InputEventTargets,
  type KeyEventLike,
} from '../../../src/interfaces/composition/inputState.js';

const CANVAS = { tagName: 'CANVAS' };

function key(code: string, overrides: Partial<KeyEventLike> = {}): KeyEventLike {
  return {
    code,
    repeat: false,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    isComposing: false,
    target: CANVAS,
    ...overrides,
  };
}

function actions(set: ReadonlySet<PlayAction>): PlayAction[] {
  return [...set].sort();
}

class FakeTarget implements InputEventTarget {
  public readonly listeners = new Map<string, Set<(event: InputDomEvent) => void>>();
  public visibilityState = 'visible';

  public addEventListener(type: string, listener: (event: InputDomEvent) => void): void {
    const set = this.listeners.get(type) ?? new Set();
    set.add(listener);
    this.listeners.set(type, set);
  }

  public removeEventListener(type: string, listener: (event: InputDomEvent) => void): void {
    this.listeners.get(type)?.delete(listener);
  }

  public count(): number {
    let total = 0;
    for (const set of this.listeners.values()) {
      total += set.size;
    }
    return total;
  }

  public dispatch(type: string, event: InputDomEvent): void {
    for (const listener of this.listeners.get(type) ?? []) {
      listener(event);
    }
  }
}

function domKey(
  code: string,
  overrides: Partial<KeyEventLike> = {},
): InputDomEvent & { readonly preventDefault: ReturnType<typeof vi.fn<() => void>> } {
  return { ...key(code, overrides), preventDefault: vi.fn<() => void>() };
}

function bound(): {
  readonly state: ReturnType<typeof createInputState>;
  readonly win: FakeTarget;
  readonly doc: FakeTarget;
  readonly unbind: () => void;
} {
  const state = createInputState();
  const win = new FakeTarget();
  const doc = new FakeTarget();
  const unbind = bindInputEvents(state, { window: win, document: doc });
  return { state, win, doc, unbind };
}

/** Compile-time check that the real DOM objects satisfy the binding targets. */
export function domTargets(win: Window, doc: Document): InputEventTargets {
  return { window: win, document: doc };
}

describe('input state mapping and holding', () => {
  it('maps the move keys by code, whatever character the layout gives', () => {
    const state = createInputState();
    for (const code of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) {
      expect(state.keyDown(key(code))).toBe(true);
    }
    expect(actions(state.fold().held)).toEqual(['back', 'forward', 'left', 'right']);
  });

  it('maps every default code to its action', () => {
    expect(DEFAULT_ACTION_TABLE).toEqual({
      KeyW: 'forward',
      KeyA: 'left',
      KeyS: 'back',
      KeyD: 'right',
      Space: 'use',
      KeyZ: 'zoom',
      KeyP: 'pause',
      Backquote: 'lab',
      ArrowLeft: 'free_cam_left',
      ArrowRight: 'free_cam_right',
      ArrowUp: 'free_cam_forward',
      ArrowDown: 'free_cam_back',
    });
    expect(Object.isFrozen(DEFAULT_ACTION_TABLE)).toBe(true);
  });

  it('holds a key until its keyup', () => {
    const state = createInputState();
    state.keyDown(key('KeyW'));
    for (let frame = 0; frame < 3; frame += 1) {
      expect(state.fold().held.has('forward')).toBe(true);
    }
    expect(state.keyUp(key('KeyW'))).toBe(true);
    expect(state.fold().held.has('forward')).toBe(false);
  });

  it('reports a held press on the first frame only', () => {
    const state = createInputState();
    state.keyDown(key('Space'));
    expect(actions(state.fold().pressed)).toEqual(['use']);
    expect(state.fold().pressed.size).toBe(0);
    expect(state.fold().pressed.size).toBe(0);
  });

  it('neither presses nor revives on a repeat', () => {
    const state = createInputState();
    state.keyDown(key('KeyW'));
    state.fold();
    expect(state.keyDown(key('KeyW', { repeat: true }))).toBe(true);
    expect(state.fold().pressed.size).toBe(0);
    state.keyUp(key('KeyW'));
    expect(state.keyDown(key('KeyW', { repeat: true }))).toBe(true);
    const frame = state.fold();
    expect(frame.held.size).toBe(0);
    expect(frame.pressed.size).toBe(0);
  });

  it('does not press twice for a duplicate keydown', () => {
    const state = createInputState();
    state.keyDown(key('Space'));
    state.fold();
    expect(state.keyDown(key('Space'))).toBe(true);
    expect(state.fold().pressed.size).toBe(0);
  });

  it('keeps a press made and released within one frame', () => {
    const state = createInputState();
    state.keyDown(key('KeyZ'));
    state.keyUp(key('KeyZ'));
    const frame = state.fold();
    expect(actions(frame.pressed)).toEqual(['zoom']);
    expect(frame.held.size).toBe(0);
  });

  it('ignores unmapped codes, including prototype names', () => {
    const state = createInputState();
    for (const code of ['KeyQ', 'Enter', 'Tab', 'toString', 'constructor']) {
      expect(state.keyDown(key(code))).toBe(false);
      expect(state.keyUp(key(code))).toBe(false);
    }
    const frame = state.fold();
    expect(frame.held.size).toBe(0);
    expect(frame.pressed.size).toBe(0);
  });

  it('holds an action while either of its two codes is held', () => {
    const state = createInputState({ KeyW: 'forward', ArrowUp: 'forward' });
    state.keyDown(key('KeyW'));
    state.keyDown(key('ArrowUp'));
    expect(actions(state.fold().pressed)).toEqual(['forward']);
    state.keyUp(key('KeyW'));
    expect(state.fold().held.has('forward')).toBe(true);
    state.keyUp(key('ArrowUp'));
    expect(state.fold().held.has('forward')).toBe(false);
  });

  it('folds frozen frames that later folds do not change', () => {
    const state = createInputState();
    state.keyDown(key('KeyW'));
    state.keyDown(key('Space'));
    const kept = state.fold();
    expect(Object.isFrozen(kept)).toBe(true);
    expect(Object.isFrozen(kept.held)).toBe(true);
    expect(Object.isFrozen(kept.pressed)).toBe(true);
    for (const set of [kept.held, kept.pressed]) {
      const writable: unknown = set;
      expect(writable instanceof Set).toBe(true);
      if (writable instanceof Set) {
        expect(() => writable.add('zoom')).toThrow(TypeError);
        expect(() => writable.delete('forward')).toThrow(TypeError);
        expect(() => {
          writable.clear();
        }).toThrow(TypeError);
      }
    }
    state.keyUp(key('KeyW'));
    state.keyDown(key('KeyZ'));
    state.fold();
    state.fold();
    expect(actions(kept.held)).toEqual(['forward', 'use']);
    expect(actions(kept.pressed)).toEqual(['forward', 'use']);
  });
});

describe('input state leaves shortcuts, text and composition alone', () => {
  it('does not act on or prevent Ctrl, Meta or Alt chords', () => {
    const state = createInputState();
    expect(state.keyDown(key('KeyZ', { metaKey: true }))).toBe(false);
    expect(state.keyDown(key('KeyZ', { ctrlKey: true }))).toBe(false);
    expect(state.keyDown(key('Space', { altKey: true }))).toBe(false);
    const frame = state.fold();
    expect(frame.held.size).toBe(0);
    expect(frame.pressed.size).toBe(0);
  });

  it('releases every held key and pending press when Meta goes down', () => {
    const state = createInputState();
    state.keyDown(key('KeyW'));
    state.fold();
    state.keyDown(key('Space'));
    expect(state.keyDown(key('MetaLeft', { metaKey: true }))).toBe(false);
    const frame = state.fold();
    expect(frame.held.size).toBe(0);
    expect(frame.pressed.size).toBe(0);
  });

  it('ignores composition input', () => {
    const state = createInputState();
    expect(state.keyDown(key('KeyW', { isComposing: true }))).toBe(false);
    expect(state.fold().held.size).toBe(0);
  });

  it('ignores editable targets and returns false', () => {
    const state = createInputState();
    const targets: unknown[] = [
      { tagName: 'INPUT' },
      { tagName: 'textarea' },
      { tagName: 'SELECT' },
      { tagName: 'DIV', isContentEditable: true },
    ];
    for (const target of targets) {
      expect(state.keyDown(key('KeyW', { target }))).toBe(false);
      expect(state.keyDown(key('Space', { target }))).toBe(false);
    }
    const frame = state.fold();
    expect(frame.held.size).toBe(0);
    expect(frame.pressed.size).toBe(0);
  });

  it('acts on and prevents a mapped code on a button or with no target', () => {
    const state = createInputState();
    expect(state.keyDown(key('Space', { target: { tagName: 'BUTTON' } }))).toBe(true);
    expect(state.keyDown(key('KeyW', { target: null }))).toBe(true);
    expect(actions(state.fold().pressed)).toEqual(['forward', 'use']);
  });
});

describe('input state releases', () => {
  it('clears held keys and pending presses on releaseAll', () => {
    const state = createInputState();
    state.keyDown(key('KeyW'));
    state.keyDown(key('Space'));
    state.releaseAll();
    const frame = state.fold();
    expect(frame.held.size).toBe(0);
    expect(frame.pressed.size).toBe(0);
  });

  it('releases on a keyup in an editable target without preventing it', () => {
    const state = createInputState();
    state.keyDown(key('KeyW'));
    expect(state.keyUp(key('KeyW', { target: { tagName: 'INPUT' } }))).toBe(false);
    expect(state.fold().held.size).toBe(0);
  });

  it('does not stick on a late keyup after a release', () => {
    const state = createInputState();
    state.keyDown(key('KeyW'));
    state.releaseAll();
    expect(state.fold().held.size).toBe(0);
    expect(state.keyUp(key('KeyW'))).toBe(true);
    expect(state.fold().held.size).toBe(0);
    state.keyDown(key('KeyW'));
    expect(actions(state.fold().pressed)).toEqual(['forward']);
  });
});

describe('bindInputEvents', () => {
  it('prevents the default only when the state says so', () => {
    const { state, win } = bound();
    const mapped = domKey('Space');
    const unmapped = domKey('Tab');
    const chord = domKey('KeyZ', { metaKey: true });
    const typed = domKey('KeyW', { target: { tagName: 'INPUT' } });
    // The Meta chord goes first: Meta releases every pending press.
    for (const event of [chord, mapped, unmapped, typed]) {
      win.dispatch('keydown', event);
    }
    expect(mapped.preventDefault).toHaveBeenCalledTimes(1);
    expect(unmapped.preventDefault).not.toHaveBeenCalled();
    expect(chord.preventDefault).not.toHaveBeenCalled();
    expect(typed.preventDefault).not.toHaveBeenCalled();
    const up = domKey('Space');
    win.dispatch('keyup', up);
    expect(up.preventDefault).toHaveBeenCalledTimes(1);
    expect(actions(state.fold().pressed)).toEqual(['use']);
  });

  it('reads keyboard fields from prototype accessors, as a real KeyboardEvent has', () => {
    class AccessorKeyEvent implements InputDomEvent {
      public readonly target = CANVAS;
      public readonly preventDefault = vi.fn<() => void>();
      public constructor(
        private readonly keyCode: string,
        private readonly ctrl: boolean,
      ) {}
      public get code(): string {
        return this.keyCode;
      }
      public get ctrlKey(): boolean {
        return this.ctrl;
      }
    }
    const { state, win } = bound();
    const chord = new AccessorKeyEvent('KeyZ', true);
    const press = new AccessorKeyEvent('KeyW', false);
    win.dispatch('keydown', chord);
    win.dispatch('keydown', press);
    expect(chord.preventDefault).not.toHaveBeenCalled();
    expect(press.preventDefault).toHaveBeenCalledTimes(1);
    expect(actions(state.fold().pressed)).toEqual(['forward']);
  });

  it('reads a DOM event with missing fields as unset', () => {
    const { state, win } = bound();
    const bare = { target: CANVAS, code: 'KeyW', preventDefault: vi.fn() };
    win.dispatch('keydown', bare);
    expect(bare.preventDefault).toHaveBeenCalledTimes(1);
    expect(state.fold().held.has('forward')).toBe(true);
  });

  it.each(['blur', 'pagehide'])('releases on window %s', (type) => {
    const { state, win } = bound();
    win.dispatch('keydown', domKey('KeyW'));
    win.dispatch('keydown', domKey('Space'));
    win.dispatch(type, { target: null, preventDefault: vi.fn() });
    const frame = state.fold();
    expect(frame.held.size).toBe(0);
    expect(frame.pressed.size).toBe(0);
  });

  it('releases on a context menu without preventing it', () => {
    const { state, win } = bound();
    win.dispatch('keydown', domKey('KeyW'));
    state.fold();
    win.dispatch('keydown', domKey('Space'));
    const menu = { target: { tagName: 'CANVAS' }, preventDefault: vi.fn<() => void>() };
    win.dispatch('contextmenu', menu);
    const frame = state.fold();
    expect(frame.held.size).toBe(0);
    expect(frame.pressed.size).toBe(0);
    expect(menu.preventDefault).not.toHaveBeenCalled();
    // The keyup the menu swallowed may still arrive later; it must not revive anything.
    win.dispatch('keyup', domKey('KeyW'));
    expect(state.fold().held.size).toBe(0);
  });

  it('releases on visibilitychange only when hidden', () => {
    const { state, win, doc } = bound();
    win.dispatch('keydown', domKey('KeyD'));
    doc.dispatch('visibilitychange', { target: null, preventDefault: vi.fn() });
    expect(state.fold().held.has('right')).toBe(true);
    doc.visibilityState = 'hidden';
    doc.dispatch('visibilitychange', { target: null, preventDefault: vi.fn() });
    expect(state.fold().held.size).toBe(0);
  });

  it('releases on focusin only for an editable target', () => {
    const { state, win, doc } = bound();
    win.dispatch('keydown', domKey('KeyW'));
    doc.dispatch('focusin', { target: { tagName: 'BUTTON' }, preventDefault: vi.fn() });
    expect(state.fold().held.has('forward')).toBe(true);
    doc.dispatch('focusin', { target: { tagName: 'INPUT' }, preventDefault: vi.fn() });
    expect(state.fold().held.size).toBe(0);
  });

  it('removes every listener on unbind', () => {
    const { state, win, doc, unbind } = bound();
    expect(win.count()).toBe(5);
    expect(win.listeners.get('contextmenu')?.size).toBe(1);
    expect(doc.count()).toBe(2);
    unbind();
    expect(win.count()).toBe(0);
    expect(doc.count()).toBe(0);
    win.dispatch('keydown', domKey('KeyW'));
    expect(state.fold().held.size).toBe(0);
  });
});
