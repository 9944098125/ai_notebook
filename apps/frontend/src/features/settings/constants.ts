import type { AccentPreset, DateFormatOption, TimeFormatOption, UserPreferences } from './types';

export const ACCENT_OPTIONS: ReadonlyArray<{
  id: AccentPreset;
  label: string;
  description: string;
  swatch: string;
}> = [
  { id: 'sage', label: 'Sage', description: 'Calm forest green (default)', swatch: '#2e6a56' },
  { id: 'indigo', label: 'Indigo', description: 'Crisp studio indigo', swatch: '#3f51b5' },
  { id: 'amber', label: 'Amber', description: 'Warm archival ochre', swatch: '#9c6514' },
  { id: 'rose', label: 'Rose', description: 'Muted terracotta rose', swatch: '#9e2a4b' },
  { id: 'slate', label: 'Slate', description: 'Minimal graphite neutral', swatch: '#3f4b5b' },
];

export const COMMON_TIMEZONES = [
  'UTC',
  'Asia/Kolkata',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Europe/Paris',
  'Asia/Dubai',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
] as const;

export const ALLOWED_AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

export function detectBrowserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function getOrdinalDay(day: number): string {
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) {
    return `${day}th`;
  }
  switch (day % 10) {
    case 1:
      return `${day}st`;
    case 2:
      return `${day}nd`;
    case 3:
      return `${day}rd`;
    default:
      return `${day}th`;
  }
}

export function formatWithPreferences(
  isoDate: string | Date,
  regional?: Pick<UserPreferences['regional'], 'timezone' | 'dateFormat' | 'timeFormat'> | null,
): string {
  const date = typeof isoDate === 'string' ? new Date(isoDate) : isoDate;
  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  const resolvedRegional = regional ?? {
    timezone: detectBrowserTimezone(),
    dateFormat: 'DD MMM YYYY' as const,
    timeFormat: '12h' as const,
  };

  let tz = resolvedRegional.timezone || 'UTC';
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
  } catch {
    tz = 'UTC';
  }

  const datePart = formatDatePart(date, tz, resolvedRegional.dateFormat);
  const timePart = formatTimePart(date, tz, resolvedRegional.timeFormat);
  return `${datePart}, ${timePart}`;
}

function formatDatePart(date: Date, timeZone: string, format: DateFormatOption): string {
  if (format === 'DD MMM YYYY') {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).formatToParts(date);

    const dayNum = Number(parts.find((p) => p.type === 'day')?.value ?? '1');
    const month = parts.find((p) => p.type === 'month')?.value ?? 'Jan';
    const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
    return `${getOrdinalDay(dayNum)} ${month} ${year}`;
  }

  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';

  switch (format) {
    case 'YYYY-MM-DD':
      return `${year}-${month}-${day}`;
    case 'DD/MM/YYYY':
      return `${day}/${month}/${year}`;
    case 'MM/DD/YYYY':
      return `${month}/${day}/${year}`;
  }
}

function formatTimePart(date: Date, timeZone: string, format: TimeFormatOption): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: format === '12h',
  }).format(date);
}
