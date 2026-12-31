import {
  BookOpen,
  Code2,
  Compass,
  Feather,
  FlaskConical,
  Heart,
  Layers,
  Lightbulb,
  Music,
  Sparkles,
  Star,
} from 'lucide-react';

import { cn } from '@/lib/utils';
import { COVER_COLOR_META, COVER_GRADIENT_META } from '../constants';
import type { CoverColor, CoverGradient, CoverIcon, CoverPattern, CoverType } from '../types';

const ICON_COMPONENTS: Record<Exclude<CoverIcon, 'none'>, typeof BookOpen> = {
  book: BookOpen,
  feather: Feather,
  sparkles: Sparkles,
  code: Code2,
  flask: FlaskConical,
  compass: Compass,
  layers: Layers,
  lightbulb: Lightbulb,
  music: Music,
  heart: Heart,
  star: Star,
};

function patternStyle(pattern: CoverPattern, lightInk: boolean): React.CSSProperties {
  const ink = lightInk ? 'rgba(255,255,255,0.18)' : 'rgba(25,25,25,0.12)';
  switch (pattern) {
    case 'dots':
      return {
        backgroundImage: `radial-gradient(${ink} 1.25px, transparent 1.25px)`,
        backgroundSize: '14px 14px',
      };
    case 'grid':
      return {
        backgroundImage: `linear-gradient(${ink} 1px, transparent 1px), linear-gradient(90deg, ${ink} 1px, transparent 1px)`,
        backgroundSize: '18px 18px',
      };
    case 'lines':
      return {
        backgroundImage: `linear-gradient(${ink} 1px, transparent 1px)`,
        backgroundSize: '100% 16px',
      };
    case 'diagonal':
      return {
        backgroundImage: `repeating-linear-gradient(45deg, ${ink}, ${ink} 1px, transparent 1px, transparent 12px)`,
      };
    case 'waves':
      return {
        backgroundImage: `repeating-linear-gradient(45deg, ${ink} 0, ${ink} 1px, transparent 1px, transparent 10px), repeating-linear-gradient(-45deg, ${ink} 0, ${ink} 1px, transparent 1px, transparent 10px)`,
      };
    default:
      return {};
  }
}

interface NotebookCoverProps {
  title: string;
  subtitle?: string;
  coverType: CoverType;
  coverColor: CoverColor;
  coverGradient: CoverGradient;
  coverPattern: CoverPattern;
  coverIcon: CoverIcon;
  coverImageUrl?: string | null;
  className?: string;
  compact?: boolean;
}

export function NotebookCover({
  title,
  subtitle,
  coverType,
  coverColor,
  coverGradient,
  coverPattern,
  coverIcon,
  coverImageUrl,
  className,
  compact = false,
}: NotebookCoverProps) {
  const colorMeta = COVER_COLOR_META.find((c) => c.value === coverColor) ?? COVER_COLOR_META[0]!;
  const gradMeta =
    COVER_GRADIENT_META.find((g) => g.value === coverGradient) ?? COVER_GRADIENT_META[0]!;

  const useImage = coverType === 'image' && Boolean(coverImageUrl);
  const useGradient = coverType === 'gradient';
  const lightText = useImage ? true : useGradient ? gradMeta.lightText : colorMeta.lightText;
  const Icon = coverIcon !== 'none' ? ICON_COMPONENTS[coverIcon] : null;

  return (
    <div
      className={cn(
        'relative flex flex-col justify-between overflow-hidden rounded-lg border border-black/10 shadow-xs',
        compact ? 'size-12 shrink-0 p-1.5' : 'aspect-[4/3] p-4',
        className,
      )}
      style={
        useImage
          ? { backgroundColor: '#1f2937' }
          : useGradient
            ? { background: gradMeta.css }
            : { backgroundColor: colorMeta.hex }
      }
    >
      {useImage && coverImageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={coverImageUrl} alt={title} className="absolute inset-0 size-full object-cover" />
      ) : null}

      {useImage ? (
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/25 to-black/10" />
      ) : null}

      {!useImage && (coverType === 'pattern' || coverPattern !== 'none') ? (
        <div
          className="pointer-events-none absolute inset-0"
          style={patternStyle(coverPattern, lightText)}
        />
      ) : null}

      <div
        className={cn(
          'relative z-10 flex items-start justify-between',
          lightText ? 'text-white' : 'text-neutral-900',
        )}
      >
        {Icon ? (
          <Icon
            className={cn(compact ? 'size-4 opacity-90' : 'size-5 opacity-90')}
            aria-hidden="true"
          />
        ) : (
          <span />
        )}
      </div>

      {compact ? null : (
        <div
          className={cn('relative z-10 space-y-0.5', lightText ? 'text-white' : 'text-neutral-900')}
        >
          <p className="line-clamp-2 font-serif text-base font-medium leading-snug">
            {title || 'Untitled Notebook'}
          </p>
          {subtitle ? <p className="line-clamp-1 text-[11px] opacity-80">{subtitle}</p> : null}
        </div>
      )}
    </div>
  );
}
