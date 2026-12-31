import { z } from 'zod';

export const notebookFormSchema = z.object({
  title: z.string().trim().min(1, 'Notebook title is required.').max(120, 'Max 120 characters.'),
  subtitle: z.string().trim().max(160, 'Max 160 characters.').optional(),
  description: z.string().trim().max(1000, 'Max 1000 characters.').optional(),
  topicId: z.string().trim().optional(),
  coverType: z.enum(['color', 'gradient', 'pattern', 'image']),
  coverColor: z.enum([
    'sage',
    'indigo',
    'amber',
    'rose',
    'slate',
    'teal',
    'violet',
    'emerald',
    'charcoal',
    'cream',
  ]),
  coverGradient: z.enum(['forest', 'dusk', 'sunrise', 'ocean', 'lavender', 'paper']),
  coverPattern: z.enum(['none', 'dots', 'grid', 'lines', 'diagonal', 'waves']),
  coverIcon: z.enum([
    'book',
    'feather',
    'sparkles',
    'code',
    'flask',
    'compass',
    'layers',
    'lightbulb',
    'music',
    'heart',
    'star',
    'none',
  ]),
  defaultHeader: z
    .object({
      enabled: z.boolean(),
      text: z.string().trim().max(120),
      align: z.enum(['left', 'center', 'right']),
    })
    .optional(),
  defaultFooter: z
    .object({
      enabled: z.boolean(),
      text: z.string().trim().max(120),
      align: z.enum(['left', 'center', 'right']),
    })
    .optional(),
});

export function validateCoverFile(file: { type: string; size: number }): string | null {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    return 'Only JPEG, PNG, and WebP images are supported.';
  }
  if (file.size <= 0) {
    return 'Selected file is empty.';
  }
  if (file.size > 5 * 1024 * 1024) {
    return 'Cover image must be 5 MB or smaller.';
  }
  return null;
}

/**
 * Checks raw binary magic bytes against the declared MIME type before showing
 * any local object-URL preview (prevents broken previews for spoofed files).
 */
export function hasValidImageMagicBytes(bytes: Uint8Array, mimeType: string): boolean {
  if (mimeType === 'image/jpeg') {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }
  if (mimeType === 'image/webp') {
    return (
      bytes.length >= 12 &&
      bytes[0] === 0x52 && // R
      bytes[1] === 0x49 && // I
      bytes[2] === 0x46 && // F
      bytes[3] === 0x46 && // F
      bytes[8] === 0x57 && // W
      bytes[9] === 0x45 && // E
      bytes[10] === 0x42 && // B
      bytes[11] === 0x50 // P
    );
  }
  return false;
}

export async function validateCoverFileMagicBytes(file: File): Promise<string | null> {
  try {
    const headerBuffer = await file.slice(0, 12).arrayBuffer();
    const bytes = new Uint8Array(headerBuffer);
    if (!hasValidImageMagicBytes(bytes, file.type)) {
      return 'Uploaded file content does not match the declared image format.';
    }
    return null;
  } catch {
    return 'Could not read the selected image file.';
  }
}

export type NotebookFormValues = z.infer<typeof notebookFormSchema>;
