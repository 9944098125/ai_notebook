import type { Editor } from '@tiptap/react';

import type { PageEditOperation } from './types';

function toTiptapNodes(markdown: string): Array<Record<string, unknown>> {
  const lines = markdown
    .split('\n')
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  if (lines.length === 0) {
    return [{ type: 'paragraph', content: [] }];
  }

  return lines.slice(0, 150).map((line) => {
    const trimmed = line.trim();
    const headingMatch = /^(#{1,6})\s+(.+)$/.exec(trimmed);
    if (headingMatch && headingMatch[1] && headingMatch[2]) {
      return {
        type: 'heading',
        attrs: { level: headingMatch[1].length },
        content: [{ type: 'text', text: headingMatch[2].trim() }],
      };
    }
    return {
      type: 'paragraph',
      content: [{ type: 'text', text: trimmed.replace(/^[-*]\s+/, '• ') }],
    };
  });
}

interface DocNodeRange {
  from: number;
  to: number;
  type: string;
  text: string;
}

function listTopLevelRanges(editor: Editor): DocNodeRange[] {
  const ranges: DocNodeRange[] = [];
  editor.state.doc.forEach((node, offset) => {
    ranges.push({
      from: offset,
      to: offset + node.nodeSize,
      type: node.type.name,
      text: node.textContent.trim(),
    });
  });
  return ranges;
}

function findHeadingRange(editor: Editor, headingText: string): DocNodeRange | null {
  const target = headingText.trim().toLowerCase();
  if (!target) return null;
  const headings = listTopLevelRanges(editor).filter((r) => r.type === 'heading');
  return (
    headings.find((h) => h.text.toLowerCase() === target) ??
    headings.find((h) => h.text.toLowerCase().includes(target)) ??
    null
  );
}

function findParagraphRange(
  editor: Editor,
  paragraphIndex?: number,
  matchText?: string,
): DocNodeRange | null {
  const paragraphs = listTopLevelRanges(editor).filter(
    (r) => r.type === 'paragraph' && r.text.length > 0,
  );
  if (typeof paragraphIndex === 'number' && paragraphIndex >= 1) {
    const byIndex = paragraphs[paragraphIndex - 1];
    if (byIndex) return byIndex;
  }
  const needle = matchText?.trim().toLowerCase();
  if (needle) {
    return (
      paragraphs.find((p) => p.text.toLowerCase() === needle) ??
      paragraphs.find((p) => p.text.toLowerCase().includes(needle)) ??
      null
    );
  }
  return null;
}

export interface PageEditExecutionResult {
  appliedCount: number;
  descriptions: string[];
  error?: string;
}

/**
 * Applies structured AI page-edit operations directly to the live Tiptap v3 editor
 * using ProseMirror/Tiptap commands (never unsafe raw HTML), triggering `onUpdate`
 * so `PageSaveCoordinator`, IndexedDB drafts, version history, and search stay in sync.
 */
export function applyPageEditOperations(
  editor: Editor,
  operations: PageEditOperation[],
): PageEditExecutionResult {
  const descriptions: string[] = [];
  let appliedCount = 0;

  for (const op of operations) {
    switch (op.op) {
      case 'clear_page': {
        editor.chain().focus().clearContent(true).run();
        appliedCount += 1;
        descriptions.push('Cleared existing page content');
        break;
      }

      case 'replace_all': {
        const nodes = toTiptapNodes(op.markdown ?? '');
        editor
          .chain()
          .focus()
          .setContent({ type: 'doc', content: nodes }, { emitUpdate: true })
          .run();
        appliedCount += 1;
        descriptions.push('Replaced page content');
        break;
      }

      case 'insert_heading': {
        const level = Math.min(6, Math.max(1, op.level ?? 1));
        const text = (op.text ?? '').trim();
        if (!text) break;
        const docEnd = editor.state.doc.content.size;
        const isDocEmpty = editor.state.doc.textContent.trim().length === 0;
        const headingNode = {
          type: 'heading',
          attrs: { level },
          content: [{ type: 'text', text }],
        };
        if (isDocEmpty) {
          editor
            .chain()
            .focus()
            .setContent({ type: 'doc', content: [headingNode] }, { emitUpdate: true })
            .run();
        } else {
          editor.chain().focus().insertContentAt(docEnd, headingNode).run();
        }
        appliedCount += 1;
        descriptions.push(`Added H${level} heading "${text}"`);
        break;
      }

      case 'insert_content': {
        const nodes = toTiptapNodes(op.markdown ?? '');
        if (nodes.length === 0) break;
        const isDocEmpty = editor.state.doc.textContent.trim().length === 0;
        if (isDocEmpty) {
          editor
            .chain()
            .focus()
            .setContent({ type: 'doc', content: nodes }, { emitUpdate: true })
            .run();
        } else {
          const docEnd = editor.state.doc.content.size;
          editor.chain().focus().insertContentAt(docEnd, nodes).run();
        }
        appliedCount += 1;
        descriptions.push('Inserted content into page');
        break;
      }

      case 'insert_below_heading': {
        const heading = findHeadingRange(editor, op.headingText ?? '');
        if (!heading) {
          return {
            appliedCount,
            descriptions,
            error: `Could not find heading "${op.headingText}" on this page.`,
          };
        }
        const nodes = toTiptapNodes(op.markdown ?? '');
        editor.chain().focus().insertContentAt(heading.to, nodes).run();
        appliedCount += 1;
        descriptions.push(`Inserted content below "${heading.text}"`);
        break;
      }

      case 'remove_heading': {
        const heading = findHeadingRange(editor, op.headingText ?? '');
        if (!heading) {
          return {
            appliedCount,
            descriptions,
            error: `Could not find heading "${op.headingText}" to remove.`,
          };
        }
        editor.chain().focus().deleteRange({ from: heading.from, to: heading.to }).run();
        appliedCount += 1;
        descriptions.push(`Removed heading "${heading.text}"`);
        break;
      }

      case 'remove_paragraph': {
        const para = findParagraphRange(editor, op.paragraphIndex, op.matchText);
        if (!para) {
          return {
            appliedCount,
            descriptions,
            error: 'Could not find the target paragraph to remove.',
          };
        }
        editor.chain().focus().deleteRange({ from: para.from, to: para.to }).run();
        appliedCount += 1;
        descriptions.push('Removed target paragraph');
        break;
      }

      case 'replace_paragraph': {
        const para = findParagraphRange(editor, op.paragraphIndex, op.matchText);
        if (!para) {
          return {
            appliedCount,
            descriptions,
            error: 'Could not find the target paragraph to rewrite.',
          };
        }
        const nodes = toTiptapNodes(op.markdown ?? '');
        editor.chain().focus().insertContentAt({ from: para.from, to: para.to }, nodes).run();
        appliedCount += 1;
        descriptions.push('Updated target paragraph');
        break;
      }

      case 'replace_text': {
        const target = (op.targetText ?? '').trim();
        if (!target) break;
        const blocks = listTopLevelRanges(editor);
        const matchBlock = blocks.find((b) => b.text.toLowerCase().includes(target.toLowerCase()));
        if (!matchBlock) {
          return {
            appliedCount,
            descriptions,
            error: `Could not find "${target}" on this page.`,
          };
        }
        const nodes = toTiptapNodes(op.replacementText ?? '');
        editor
          .chain()
          .focus()
          .insertContentAt({ from: matchBlock.from, to: matchBlock.to }, nodes)
          .run();
        appliedCount += 1;
        descriptions.push(`Replaced "${target}"`);
        break;
      }
    }
  }

  return { appliedCount, descriptions };
}
