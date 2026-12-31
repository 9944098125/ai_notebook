export interface TiptapTextParagraphNode {
  type: 'paragraph';
  content?: Array<{ type: 'text'; text: string }>;
}

/**
 * Converts plain-text OCR output into safe Tiptap paragraph nodes without
 * ever interpreting provider text as HTML.
 */
export function plainTextToTiptapNodes(rawText: string): TiptapTextParagraphNode[] {
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\0/g, '').trim();
  if (!normalized) return [];
  return normalized.split('\n').map((line) => {
    const cleanLine = line.trimEnd();
    return cleanLine.length > 0
      ? { type: 'paragraph', content: [{ type: 'text', text: cleanLine }] }
      : { type: 'paragraph' };
  });
}
