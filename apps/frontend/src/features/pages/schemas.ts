import { z } from 'zod';

import type { DisplayUnit } from './types';

const PAGE_MIN_DIMENSION_MM = 50;
const PAGE_MAX_DIMENSION_MM = 1000;
const MM_PER_CM = 10;
const MM_PER_INCH = 25.4;
const hexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a valid 6-digit hex color.');

function convertToMm(value: number, unit: DisplayUnit): number {
  if (unit === 'cm') return Math.round(value * MM_PER_CM * 100) / 100;
  if (unit === 'in') return Math.round(value * MM_PER_INCH * 100) / 100;
  return Math.round(value * 100) / 100;
}

export function validateDimensionsInUnit(
  width: number,
  height: number,
  unit: DisplayUnit,
): string | null {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return 'Width and height must be positive numbers.';
  }
  const widthMm = convertToMm(width, unit);
  const heightMm = convertToMm(height, unit);
  if (
    widthMm < PAGE_MIN_DIMENSION_MM ||
    widthMm > PAGE_MAX_DIMENSION_MM ||
    heightMm < PAGE_MIN_DIMENSION_MM ||
    heightMm > PAGE_MAX_DIMENSION_MM
  ) {
    return `Dimensions must be between ${PAGE_MIN_DIMENSION_MM} mm and ${PAGE_MAX_DIMENSION_MM} mm.`;
  }
  return null;
}

export const pageSettingsSchema = z
  .object({
    title: z.string().trim().min(1, 'Page title is required.').max(120, 'Max 120 characters.'),
    width: z.number().finite().positive('Width must be positive.'),
    height: z.number().finite().positive('Height must be positive.'),
    unit: z.enum(['mm', 'cm', 'in']),
    orientation: z.enum(['portrait', 'landscape']),
    backgroundType: z.enum(['plain', 'ruled', 'grid']),
    backgroundColor: hexColorSchema,
    showPageNumber: z.boolean(),
  })
  .superRefine((data, ctx) => {
    const err = validateDimensionsInUnit(data.width, data.height, data.unit);
    if (err) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['width'],
        message: err,
      });
    }
  });

export type PageSettingsFormValues = z.infer<typeof pageSettingsSchema>;
