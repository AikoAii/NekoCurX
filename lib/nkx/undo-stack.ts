export const DEFAULT_UNDO_MAX_ENTRIES = 50;
export const DEFAULT_COALESCE_WINDOW_MS = 600;

export interface UndoStack<T> {
  past: T[];
  present: T;
  future: T[];
  maxEntries: number;
}

export function createUndoStack<T>(
  initial: T,
  maxEntries = DEFAULT_UNDO_MAX_ENTRIES
): UndoStack<T> {
  const boundedMax = Math.max(1, Math.floor(maxEntries));
  return {
    past: [],
    present: initial,
    future: [],
    maxEntries: boundedMax,
  };
}

/**
 * Pure helper to determine whether rapid consecutive edits (e.g. dragging
 * a hotspot or tapping number steppers) should coalesce into the current
 * undo entry instead of flooding the history stack.
 */
export function shouldCoalesceEdit(
  lastKey: string | null,
  lastAt: number,
  nextKey: string | null,
  now: number,
  windowMs = DEFAULT_COALESCE_WINDOW_MS
): boolean {
  if (!lastKey || !nextKey || lastKey !== nextKey) return false;
  if (!Number.isFinite(lastAt) || !Number.isFinite(now)) return false;
  const elapsed = now - lastAt;
  return elapsed >= 0 && elapsed < windowMs;
}

/**
 * Records a new present state, truncating any redo branch (`future`) and
 * bounding `past` length to `maxEntries`. When `replacePresent` is true,
 * the current `present` is updated in place without pushing an extra step
 * (used for coalesced rapid edits).
 */
export function pushUndoState<T>(
  stack: UndoStack<T>,
  next: T,
  options?: { replacePresent?: boolean }
): UndoStack<T> {
  if (Object.is(stack.present, next)) {
    return stack;
  }
  if (options?.replacePresent) {
    return {
      past: stack.past,
      present: next,
      future: [],
      maxEntries: stack.maxEntries,
    };
  }
  const nextPast =
    stack.past.length >= stack.maxEntries
      ? [...stack.past.slice(stack.past.length - stack.maxEntries + 1), stack.present]
      : [...stack.past, stack.present];
  return {
    past: nextPast,
    present: next,
    future: [],
    maxEntries: stack.maxEntries,
  };
}

export function undo<T>(stack: UndoStack<T>): UndoStack<T> {
  if (stack.past.length === 0) return stack;
  const previous = stack.past[stack.past.length - 1];
  return {
    past: stack.past.slice(0, -1),
    present: previous,
    future: [stack.present, ...stack.future],
    maxEntries: stack.maxEntries,
  };
}

export function redo<T>(stack: UndoStack<T>): UndoStack<T> {
  if (stack.future.length === 0) return stack;
  const [next, ...restFuture] = stack.future;
  const nextPast =
    stack.past.length >= stack.maxEntries
      ? [...stack.past.slice(stack.past.length - stack.maxEntries + 1), stack.present]
      : [...stack.past, stack.present];
  return {
    past: nextPast,
    present: next,
    future: restFuture,
    maxEntries: stack.maxEntries,
  };
}

export function clearUndoStack<T>(
  initial: T,
  maxEntries = DEFAULT_UNDO_MAX_ENTRIES
): UndoStack<T> {
  return createUndoStack(initial, maxEntries);
}

export function canUndo<T>(stack: UndoStack<T>): boolean {
  return stack.past.length > 0;
}

export function canRedo<T>(stack: UndoStack<T>): boolean {
  return stack.future.length > 0;
}
