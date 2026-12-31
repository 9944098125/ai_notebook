interface TiptapNodeLike {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  content?: TiptapNodeLike[];
}

function collectNodeText(node: TiptapNodeLike): string {
  if (typeof node.text === 'string') {
    return node.text;
  }
  if (!Array.isArray(node.content)) {
    return '';
  }
  return node.content.map(collectNodeText).join('');
}

/**
 * Extracts human-readable structured blocks (numbered headings, paragraphs,
 * lists, code blocks, and tables) from a Tiptap document JSON so the Notebook
 * Assistant can reference exact headings or paragraphs (e.g. "second paragraph").
 */
export function extractStructuredTiptapOutline(document: unknown): string {
  if (!document || typeof document !== 'object') {
    return '';
  }
  const root = document as { content?: unknown };
  const topNodes = Array.isArray(root.content) ? (root.content as TiptapNodeLike[]) : [];
  if (topNodes.length === 0) {
    return '';
  }

  const lines: string[] = [];
  let paragraphCount = 0;

  for (const node of topNodes) {
    const type = node.type ?? '';
    if (type === 'heading') {
      const level = typeof node.attrs?.level === 'number' ? node.attrs.level : 1;
      const text = collectNodeText(node).trim();
      if (text) {
        lines.push(`[H${level}] ${text}`);
      }
      continue;
    }

    if (type === 'paragraph') {
      const text = collectNodeText(node).trim();
      if (text) {
        paragraphCount += 1;
        lines.push(`[P${paragraphCount}] ${text}`);
      }
      continue;
    }

    if (type === 'bulletList' || type === 'orderedList' || type === 'taskList') {
      const items = Array.isArray(node.content) ? node.content : [];
      items.forEach((item, idx) => {
        const text = collectNodeText(item).trim();
        if (text) {
          const prefix =
            type === 'orderedList'
              ? `${idx + 1}.`
              : type === 'taskList'
                ? item.attrs?.checked
                  ? '[x]'
                  : '[ ]'
                : '-';
          lines.push(`${prefix} ${text}`);
        }
      });
      continue;
    }

    if (type === 'blockquote') {
      const text = collectNodeText(node).trim();
      if (text) {
        lines.push(`> ${text}`);
      }
      continue;
    }

    if (type === 'codeBlock') {
      const lang = typeof node.attrs?.language === 'string' ? node.attrs.language : '';
      const text = collectNodeText(node).trim();
      if (text) {
        lines.push(`\`\`\`${lang}\n${text}\n\`\`\``);
      }
      continue;
    }

    if (type === 'table') {
      const rows = Array.isArray(node.content) ? node.content : [];
      for (const row of rows) {
        const cells = Array.isArray(row.content) ? row.content : [];
        const cellTexts = cells.map((cell) => collectNodeText(cell).trim());
        if (cellTexts.some(Boolean)) {
          lines.push(`| ${cellTexts.join(' | ')} |`);
        }
      }
      continue;
    }

    const fallbackText = collectNodeText(node).trim();
    if (fallbackText) {
      lines.push(fallbackText);
    }
  }

  return lines.join('\n');
}

const ORDINAL_WORDS: Record<string, number> = {
  first: 1,
  second: 2,
  third: 3,
  fourth: 4,
  fifth: 5,
  sixth: 6,
};

/**
 * Resolves explicit or natural-language page references (e.g. "Page 1", "pages 1 and 2",
 * "first page", "all pages") against the active notebook's page list.
 */
export function resolveReferencedPageIds(
  prompt: string | undefined,
  pages: Array<{ id: string; pageNumber: number; title: string }>,
  activePageId?: string | null,
): string[] {
  if (pages.length === 0) return [];
  const cleanPrompt = (prompt ?? '').toLowerCase();

  // Broad notebook-wide queries retrieve all pages (capped by AI_MAX_CONTEXT_CHARS downstream).
  if (
    /\b(all pages|entire notebook|whole notebook|this notebook|all the pages|summarize (the )?notebook|topics (have i|covered)|difference between)\b/.test(
      cleanPrompt,
    )
  ) {
    return pages.map((p) => p.id);
  }

  const matchedNumbers = new Set<number>();

  // Match "page 1", "pages 1 and 2", "page #3", "p. 2"
  const numRegex = /\b(?:pages?|p\.?)\s*#?\s*(\d+)(?:\s*(?:,|and|&|-|to)\s*#?\s*(\d+))?/gi;
  for (const match of cleanPrompt.matchAll(numRegex)) {
    const n1 = Number(match[1]);
    if (Number.isInteger(n1) && n1 > 0) matchedNumbers.add(n1);
    const n2 = Number(match[2]);
    if (Number.isInteger(n2) && n2 > 0) {
      if (match[0].includes('-') || match[0].includes('to')) {
        for (let k = Math.min(n1, n2); k <= Math.min(Math.max(n1, n2), n1 + 10); k += 1) {
          matchedNumbers.add(k);
        }
      } else {
        matchedNumbers.add(n2);
      }
    }
  }

  // Match ordinal words like "first page", "second page"
  for (const [word, num] of Object.entries(ORDINAL_WORDS)) {
    if (new RegExp(`\\b${word}\\s+page\\b`, 'i').test(cleanPrompt)) {
      matchedNumbers.add(num);
    }
  }
  if (/\blast\s+page\b/i.test(cleanPrompt) && pages[pages.length - 1]) {
    matchedNumbers.add(pages[pages.length - 1]!.pageNumber);
  }

  const resolvedIds = new Set<string>();
  for (const page of pages) {
    if (matchedNumbers.has(page.pageNumber)) {
      resolvedIds.add(page.id);
    } else if (
      page.title.trim().length >= 3 &&
      cleanPrompt.includes(page.title.trim().toLowerCase())
    ) {
      resolvedIds.add(page.id);
    }
  }

  if (activePageId && pages.some((p) => p.id === activePageId)) {
    if (resolvedIds.size === 0 || /\b(current|this)\s+page\b/i.test(cleanPrompt)) {
      resolvedIds.add(activePageId);
    }
  }

  // If still empty (general question about notebook), include up to the first 6 pages.
  if (resolvedIds.size === 0) {
    for (const page of pages.slice(0, 6)) {
      resolvedIds.add(page.id);
    }
  }

  return pages.filter((p) => resolvedIds.has(p.id)).map((p) => p.id);
}
