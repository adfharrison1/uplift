/**
 * Keyboard input state (`src/interfaces/composition/inputState.ts`).
 *
 * Records keys by physical `KeyboardEvent.code` through a code-to-action table
 * and folds them into one input frame per animation frame: the actions held
 * now and the actions pressed since the last fold. Shortcuts (Ctrl, Meta, Alt),
 * IME composition and editable targets are left alone. Focus loss, a hidden or
 * unloaded page, an editable focus, a context menu and Meta release every key, so a lost
 * `keyup` cannot leave the player walking. Headless: `bindInputEvents` takes
 * event-target-shaped objects, so tests drive it with fakes.
 */
import type { PlayAction } from '../../application/index.js';

export const DEFAULT_ACTION_TABLE: Readonly<Record<string, PlayAction>> = Object.freeze({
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

/** The fields of a `KeyboardEvent` the input state reads. */
export interface KeyEventLike {
  readonly code: string;
  readonly repeat: boolean;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
  readonly isComposing: boolean;
  readonly target: unknown;
}

export interface InputFrame {
  readonly held: ReadonlySet<PlayAction>;
  readonly pressed: ReadonlySet<PlayAction>;
}

export interface InputState {
  /** Returns true when the page should prevent the event's default. */
  keyDown(event: KeyEventLike): boolean;
  /** Releases the code wherever the focus is; returns true when the page should prevent the default. */
  keyUp(event: KeyEventLike): boolean;
  releaseAll(): void;
  /** Returns a new frozen frame and clears pending presses. A kept frame never changes. */
  fold(): InputFrame;
}

/** A subset of `Event`, so a real `Window` or `Document` satisfies the targets below. */
export interface InputDomEvent {
  readonly target: unknown;
  preventDefault(): void;
}

export interface InputEventTarget {
  addEventListener(type: string, listener: (event: InputDomEvent) => void): void;
  removeEventListener(type: string, listener: (event: InputDomEvent) => void): void;
}

export interface InputDocumentTarget extends InputEventTarget {
  readonly visibilityState: string;
}

export interface InputEventTargets {
  readonly window: InputEventTarget;
  readonly document: InputDocumentTarget;
}

/** A `Set` that refuses `add`, `delete` and `clear` once built; `Object.freeze` alone does not. */
class FrozenActionSet extends Set<PlayAction> {
  private readonly sealed: boolean;

  public constructor(values: Iterable<PlayAction>) {
    super();
    for (const value of values) {
      super.add(value);
    }
    this.sealed = true;
    Object.freeze(this);
  }

  public override add(value: PlayAction): this {
    if (this.sealed) {
      throw new TypeError('An input frame set cannot change');
    }
    return super.add(value);
  }

  public override delete(): boolean {
    throw new TypeError('An input frame set cannot change');
  }

  public override clear(): void {
    throw new TypeError('An input frame set cannot change');
  }
}

const EDITABLE_TAGS: ReadonlySet<string> = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

export function isEditableTarget(target: unknown): boolean {
  if (typeof target !== 'object' || target === null) {
    return false;
  }
  if ('isContentEditable' in target && target.isContentEditable === true) {
    return true;
  }
  return 'tagName' in target && typeof target.tagName === 'string'
    ? EDITABLE_TAGS.has(target.tagName.toUpperCase())
    : false;
}

export function createInputState(
  table: Readonly<Record<string, PlayAction>> = DEFAULT_ACTION_TABLE,
): InputState {
  // A Map keeps `Object.prototype` names such as `toString` out of the lookup.
  const actions = new Map<string, PlayAction>(Object.entries(table));
  const heldCodes = new Set<string>();
  let pending = new Set<PlayAction>();

  const leftAlone = (event: KeyEventLike): boolean =>
    event.isComposing ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    isEditableTarget(event.target);

  const releaseAll = (): void => {
    heldCodes.clear();
    pending = new Set();
  };

  return {
    keyDown(event) {
      if (event.isComposing) {
        return false;
      }
      if (event.metaKey) {
        // macOS withholds a non-modifier keyup while Cmd is down, so let nothing stay held.
        releaseAll();
        return false;
      }
      if (leftAlone(event)) {
        return false;
      }
      const action = actions.get(event.code);
      if (action === undefined) {
        return false;
      }
      if (event.repeat || heldCodes.has(event.code)) {
        return true;
      }
      heldCodes.add(event.code);
      pending.add(action);
      return true;
    },
    keyUp(event) {
      heldCodes.delete(event.code);
      return !leftAlone(event) && actions.has(event.code);
    },
    releaseAll,
    fold() {
      const held = new Set<PlayAction>();
      for (const code of heldCodes) {
        const action = actions.get(code);
        if (action !== undefined) {
          held.add(action);
        }
      }
      const frame: InputFrame = Object.freeze({
        held: new FrozenActionSet(held),
        pressed: new FrozenActionSet(pending),
      });
      pending = new Set();
      return frame;
    },
  };
}

/** Reads the keyboard fields from a DOM event; a missing field reads as unset. */
function keyEventFrom(event: InputDomEvent): KeyEventLike {
  const flag = (name: string): boolean => name in event && Reflect.get(event, name) === true;
  const code = 'code' in event ? Reflect.get(event, 'code') : undefined;
  return {
    code: typeof code === 'string' ? code : '',
    repeat: flag('repeat'),
    ctrlKey: flag('ctrlKey'),
    metaKey: flag('metaKey'),
    altKey: flag('altKey'),
    isComposing: flag('isComposing'),
    target: event.target,
  };
}

/** Registers the page listeners and returns a function that removes every one. */
export function bindInputEvents(state: InputState, targets: InputEventTargets): () => void {
  const onKeyDown = (event: InputDomEvent): void => {
    if (state.keyDown(keyEventFrom(event))) {
      event.preventDefault();
    }
  };
  const onKeyUp = (event: InputDomEvent): void => {
    if (state.keyUp(keyEventFrom(event))) {
      event.preventDefault();
    }
  };
  const onRelease = (): void => {
    state.releaseAll();
  };
  const onVisibility = (): void => {
    if (targets.document.visibilityState === 'hidden') {
      state.releaseAll();
    }
  };
  const onFocusIn = (event: InputDomEvent): void => {
    if (isEditableTarget(event.target)) {
      state.releaseAll();
    }
  };
  const bindings: ReadonlyArray<
    readonly [InputEventTarget, string, (event: InputDomEvent) => void]
  > = [
    [targets.window, 'keydown', onKeyDown],
    [targets.window, 'keyup', onKeyUp],
    [targets.window, 'blur', onRelease],
    [targets.window, 'pagehide', onRelease],
    // A context menu can swallow a keyup without a blur; it is released but never prevented.
    [targets.window, 'contextmenu', onRelease],
    [targets.document, 'visibilitychange', onVisibility],
    [targets.document, 'focusin', onFocusIn],
  ];
  for (const [target, type, listener] of bindings) {
    target.addEventListener(type, listener);
  }
  return () => {
    for (const [target, type, listener] of bindings) {
      target.removeEventListener(type, listener);
    }
  };
}
