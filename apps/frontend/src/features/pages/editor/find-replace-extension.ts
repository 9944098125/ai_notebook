import { Extension } from '@tiptap/react';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

export interface FindMatchRange {
  from: number;
  to: number;
}

export interface FindReplaceState {
  searchTerm: string;
  caseSensitive: boolean;
  matches: FindMatchRange[];
  activeIndex: number;
  decorations: DecorationSet;
}

export const findReplacePluginKey = new PluginKey<FindReplaceState>('souvenirFindReplace');

declare module '@tiptap/react' {
  interface Commands<ReturnType> {
    findReplace: {
      setFindQuery: (searchTerm: string, caseSensitive: boolean) => ReturnType;
      clearFindQuery: () => ReturnType;
      nextFindMatch: () => ReturnType;
      prevFindMatch: () => ReturnType;
      replaceCurrentMatch: (replaceTerm: string) => ReturnType;
      replaceAllMatches: (replaceTerm: string) => ReturnType;
    };
  }
}

export function findMatchesInDoc(
  doc: ProseMirrorNode,
  searchTerm: string,
  caseSensitive: boolean,
): FindMatchRange[] {
  if (!searchTerm) return [];
  const needle = caseSensitive ? searchTerm : searchTerm.toLowerCase();
  const matches: FindMatchRange[] = [];

  doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return;
    const text = caseSensitive ? node.text : node.text.toLowerCase();
    let idx = 0;
    while (idx <= text.length) {
      const found = text.indexOf(needle, idx);
      if (found === -1) break;
      matches.push({
        from: pos + found,
        to: pos + found + needle.length,
      });
      idx = found + Math.max(1, needle.length);
    }
  });

  return matches;
}

function buildDecorations(
  doc: ProseMirrorNode,
  matches: FindMatchRange[],
  activeIndex: number,
): DecorationSet {
  if (matches.length === 0) return DecorationSet.empty;
  const decos = matches.map((m, idx) =>
    Decoration.inline(m.from, m.to, {
      class:
        idx === activeIndex
          ? 'souvenir-search-match souvenir-search-match-active'
          : 'souvenir-search-match',
    }),
  );
  return DecorationSet.create(doc, decos);
}

export const FindReplaceExtension = Extension.create({
  name: 'findReplace',

  addCommands() {
    return {
      setFindQuery:
        (searchTerm: string, caseSensitive: boolean) =>
        ({ tr, dispatch }) => {
          if (dispatch) {
            dispatch(
              tr.setMeta(findReplacePluginKey, {
                type: 'setQuery',
                searchTerm,
                caseSensitive,
              }),
            );
          }
          return true;
        },
      clearFindQuery:
        () =>
        ({ tr, dispatch }) => {
          if (dispatch) {
            dispatch(
              tr.setMeta(findReplacePluginKey, {
                type: 'setQuery',
                searchTerm: '',
                caseSensitive: false,
              }),
            );
          }
          return true;
        },
      nextFindMatch:
        () =>
        ({ tr, state, dispatch }) => {
          const pluginState = findReplacePluginKey.getState(state);
          if (!pluginState || pluginState.matches.length === 0) return false;
          const nextIndex = (pluginState.activeIndex + 1) % pluginState.matches.length;
          if (dispatch) {
            dispatch(
              tr.setMeta(findReplacePluginKey, { type: 'setIndex', activeIndex: nextIndex }),
            );
          }
          return true;
        },
      prevFindMatch:
        () =>
        ({ tr, state, dispatch }) => {
          const pluginState = findReplacePluginKey.getState(state);
          if (!pluginState || pluginState.matches.length === 0) return false;
          const prevIndex =
            (pluginState.activeIndex - 1 + pluginState.matches.length) % pluginState.matches.length;
          if (dispatch) {
            dispatch(
              tr.setMeta(findReplacePluginKey, { type: 'setIndex', activeIndex: prevIndex }),
            );
          }
          return true;
        },
      replaceCurrentMatch:
        (replaceTerm: string) =>
        ({ tr, state, dispatch }) => {
          const pluginState = findReplacePluginKey.getState(state);
          if (!pluginState || pluginState.matches.length === 0) return false;
          const active = pluginState.matches[pluginState.activeIndex];
          if (!active) return false;
          if (dispatch) {
            tr.insertText(replaceTerm, active.from, active.to);
            dispatch(tr);
          }
          return true;
        },
      replaceAllMatches:
        (replaceTerm: string) =>
        ({ tr, state, dispatch }) => {
          const pluginState = findReplacePluginKey.getState(state);
          if (!pluginState || pluginState.matches.length === 0) return false;
          if (dispatch) {
            // Apply from end to start so earlier positions remain valid.
            for (let i = pluginState.matches.length - 1; i >= 0; i -= 1) {
              const match = pluginState.matches[i];
              if (match) {
                tr.insertText(replaceTerm, match.from, match.to);
              }
            }
            dispatch(tr);
          }
          return true;
        },
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin<FindReplaceState>({
        key: findReplacePluginKey,
        state: {
          init() {
            return {
              searchTerm: '',
              caseSensitive: false,
              matches: [],
              activeIndex: 0,
              decorations: DecorationSet.empty,
            };
          },
          apply(tr, value, _oldState, newState) {
            const meta = tr.getMeta(findReplacePluginKey) as
              | { type: 'setQuery'; searchTerm: string; caseSensitive: boolean }
              | { type: 'setIndex'; activeIndex: number }
              | undefined;

            if (meta?.type === 'setQuery') {
              const matches = findMatchesInDoc(newState.doc, meta.searchTerm, meta.caseSensitive);
              const activeIndex = matches.length > 0 ? 0 : 0;
              return {
                searchTerm: meta.searchTerm,
                caseSensitive: meta.caseSensitive,
                matches,
                activeIndex,
                decorations: buildDecorations(newState.doc, matches, activeIndex),
              };
            }

            if (meta?.type === 'setIndex') {
              const clamped =
                value.matches.length > 0
                  ? Math.max(0, Math.min(meta.activeIndex, value.matches.length - 1))
                  : 0;
              return {
                ...value,
                activeIndex: clamped,
                decorations: buildDecorations(newState.doc, value.matches, clamped),
              };
            }

            if (tr.docChanged && value.searchTerm) {
              const matches = findMatchesInDoc(newState.doc, value.searchTerm, value.caseSensitive);
              const activeIndex =
                matches.length > 0 ? Math.min(value.activeIndex, matches.length - 1) : 0;
              return {
                ...value,
                matches,
                activeIndex,
                decorations: buildDecorations(newState.doc, matches, activeIndex),
              };
            }

            return value;
          },
        },
        props: {
          decorations(state) {
            return findReplacePluginKey.getState(state)?.decorations ?? DecorationSet.empty;
          },
        },
      }),
    ];
  },
});
