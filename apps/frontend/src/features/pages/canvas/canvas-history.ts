import type { PageObject } from '../objects/types';

export const MAX_CANVAS_HISTORY_ENTRIES = 60;

interface PageHistoryStack {
  past: PageObject[][];
  future: PageObject[][];
}

function cloneObjects(objects: readonly PageObject[]): PageObject[] {
  return JSON.parse(JSON.stringify(objects)) as PageObject[];
}

export class CanvasHistoryManager {
  private readonly stacks = new Map<string, PageHistoryStack>();

  private getStack(pageId: string): PageHistoryStack {
    let stack = this.stacks.get(pageId);
    if (!stack) {
      stack = { past: [], future: [] };
      this.stacks.set(pageId, stack);
    }
    return stack;
  }

  push(pageId: string, previousObjects: readonly PageObject[]): void {
    const stack = this.getStack(pageId);
    stack.past.push(cloneObjects(previousObjects));
    if (stack.past.length > MAX_CANVAS_HISTORY_ENTRIES) {
      stack.past.shift();
    }
    stack.future = [];
  }

  canUndo(pageId: string): boolean {
    return (this.stacks.get(pageId)?.past.length ?? 0) > 0;
  }

  canRedo(pageId: string): boolean {
    return (this.stacks.get(pageId)?.future.length ?? 0) > 0;
  }

  undo(pageId: string, currentObjects: readonly PageObject[]): PageObject[] | null {
    const stack = this.stacks.get(pageId);
    if (!stack || stack.past.length === 0) return null;
    const prev = stack.past.pop()!;
    stack.future.push(cloneObjects(currentObjects));
    if (stack.future.length > MAX_CANVAS_HISTORY_ENTRIES) {
      stack.future.shift();
    }
    return cloneObjects(prev);
  }

  redo(pageId: string, currentObjects: readonly PageObject[]): PageObject[] | null {
    const stack = this.stacks.get(pageId);
    if (!stack || stack.future.length === 0) return null;
    const next = stack.future.pop()!;
    stack.past.push(cloneObjects(currentObjects));
    if (stack.past.length > MAX_CANVAS_HISTORY_ENTRIES) {
      stack.past.shift();
    }
    return cloneObjects(next);
  }

  clearPage(pageId: string): void {
    this.stacks.delete(pageId);
  }
}
