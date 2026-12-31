import type { Editor } from '@tiptap/react';

import type { NotebookHeaderFooterConfig } from '@/features/notebooks/types';
import type { EditorThemeOption, TextSizeOption } from '@/features/settings/types';
import { cn } from '@/lib/utils';
import {
  isDarkHexColor,
  resolveEditorSurfaceColor,
  resolveEffectiveHeaderFooter,
  resolveRuledLineStepPx,
  resolveRuledTextOffsetPx,
} from '../constants';
import type { CanvasToolSettings } from '../canvas/canvas-toolbar';
import { HybridCanvasLayer } from '../canvas/hybrid-canvas-layer';
import type { MathEditRequest } from '../editor/math-extension';
import {
  type FlowImageSelection,
  type ImageUploadState,
  NotebookPageEditor,
} from '../editor/notebook-page-editor';
import type { SlashCommandCallbacks } from '../editor/slash-command';
import type { TiptapDoc } from '../editor/types';
import type { PageObject } from '../objects/types';
import type {
  PageBackgroundType,
  PageDocumentSection,
  PageHeaderFooterOverride,
  PageStructuredDocument,
  PageTemplateId,
} from '../types';

interface PageSurfaceProps {
  pageId?: string;
  notebookId?: string;
  title: string;
  pageNumber: number;
  widthMm: number;
  heightMm: number;
  backgroundType: PageBackgroundType;
  backgroundColor: string;
  showPageNumber: boolean;
  templateId: PageTemplateId;
  document?: PageStructuredDocument | null;
  documentVersion?: number;
  editorTheme?: EditorThemeOption;
  textSize?: TextSizeOption;
  validPageIds?: readonly string[];
  replaceDocToken?: number;
  editable?: boolean;
  compact?: boolean;
  spreadPosition?: 'single' | 'left' | 'right';
  isActiveInSpread?: boolean;
  notebookHeader?: NotebookHeaderFooterConfig;
  notebookFooter?: NotebookHeaderFooterConfig;
  headerOverride?: PageHeaderFooterOverride;
  footerOverride?: PageHeaderFooterOverride;
  className?: string;
  onEditorReady?: (editor: Editor | null) => void;
  onEditorFocus?: (pageId: string, editor: Editor) => void;
  onActivate?: () => void;
  onDocumentChange?: (pageId: string, doc: TiptapDoc) => void;
  onRequestEditMath?: (req: MathEditRequest) => void;
  onRequestLink?: () => void;
  slashCallbacksRef?: React.MutableRefObject<SlashCommandCallbacks>;
  pageObjects?: PageObject[];
  selectedObjectIds?: string[];
  canvasToolSettings?: CanvasToolSettings;
  snapToGrid?: boolean;
  onSelectObjects?: (objectIds: string[]) => void;
  onCommitCanvasObjects?: (nextObjects: PageObject[], recordHistory?: boolean) => void;
  onFlowImageSelectionChange?: (selection: FlowImageSelection | null) => void;
  onImageUploadStateChange?: (state: ImageUploadState) => void;
}

export function buildBackgroundStyle(
  backgroundType: PageBackgroundType,
  backgroundColor: string,
  widthMm: number,
  compact: boolean,
  textSize: TextSizeOption = 'medium',
): React.CSSProperties {
  const isDark = isDarkHexColor(backgroundColor);
  const lineColor = isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(15, 23, 42, 0.11)';
  const subtleColor = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.07)';

  if (backgroundType === 'ruled') {
    const stepCss = compact
      ? `${Math.max(4, (9 / Math.max(widthMm, 50)) * 100 * 1.6)}%`
      : `${resolveRuledLineStepPx(textSize)}px`;
    return {
      backgroundColor: compact ? backgroundColor : 'transparent',
      backgroundImage: `linear-gradient(to bottom, transparent calc(100% - 1px), ${lineColor} calc(100% - 1px))`,
      backgroundSize: `100% ${stepCss}`,
      backgroundPosition: '0 0',
    };
  }

  // Scale grid spacing proportionally to canonical mm page width.
  const baseStepMm = 7;
  const pct = (baseStepMm / Math.max(widthMm, 50)) * 100;
  const stepCss = compact
    ? `${Math.max(4, pct * 1.6)}%`
    : `${Math.max(18, Math.round((pct / 100) * 680))}px`;

  if (backgroundType === 'grid') {
    return {
      backgroundColor,
      backgroundImage: `linear-gradient(to right, ${subtleColor} 1px, transparent 1px), linear-gradient(to bottom, ${subtleColor} 1px, transparent 1px)`,
      backgroundSize: `${stepCss} ${stepCss}`,
    };
  }

  return { backgroundColor };
}

function renderTemplateSection(section: PageDocumentSection, isDark: boolean, compact: boolean) {
  const borderClass = isDark ? 'border-white/20' : 'border-slate-900/15';
  const headingClass = isDark ? 'text-white/75' : 'text-slate-700';
  const mutedClass = isDark ? 'text-white/45' : 'text-slate-500';

  if (section.kind === 'meta') {
    return (
      <div
        key={section.id}
        className={cn(
          'grid gap-2 border-b pb-2.5',
          borderClass,
          compact ? 'grid-cols-2' : 'sm:grid-cols-3',
        )}
      >
        {(section.items ?? []).map((item) => (
          <div key={item} className={cn('border-b pb-1 text-[11px]', borderClass, mutedClass)}>
            {item}
          </div>
        ))}
      </div>
    );
  }

  if (section.kind === 'columns') {
    const cols = section.columns ?? [];
    const isCornell = cols.length === 2;
    return (
      <div
        key={section.id}
        className={cn(
          'grid flex-1 gap-3',
          isCornell ? 'grid-cols-[30%_1fr]' : 'grid-cols-2 sm:grid-cols-4',
        )}
      >
        {cols.map((col) => (
          <div key={col} className={cn('rounded-md border p-2.5', borderClass, compact && 'p-1')}>
            <p className={cn('text-[10px] font-semibold uppercase tracking-wide', headingClass)}>
              {col}
            </p>
          </div>
        ))}
      </div>
    );
  }

  if (section.kind === 'checklist') {
    return (
      <div key={section.id} className={cn('space-y-1.5 rounded-md border p-3', borderClass)}>
        <p className={cn('text-[10px] font-semibold uppercase tracking-wide', headingClass)}>
          {section.label}
        </p>
        <ul className="space-y-1.5">
          {(section.items ?? []).map((item) => (
            <li key={item} className={cn('flex items-center gap-2 text-xs', mutedClass)}>
              <span className={cn('size-3 shrink-0 rounded-[3px] border', borderClass)} />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  if (section.kind === 'schedule') {
    return (
      <div key={section.id} className={cn('rounded-md border p-3', borderClass)}>
        <p className={cn('mb-2 text-[10px] font-semibold uppercase tracking-wide', headingClass)}>
          {section.label}
        </p>
        <div className="divide-y divide-current/10">
          {(section.items ?? []).map((slot) => (
            <div key={slot} className={cn('flex items-center py-1 text-[11px]', mutedClass)}>
              <span className="w-12 font-mono">{slot}</span>
              <span className={cn('h-px flex-1 border-b', borderClass)} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div key={section.id} className={cn('min-h-[72px] rounded-md border p-3', borderClass)}>
      <p className={cn('text-[10px] font-semibold uppercase tracking-wide', headingClass)}>
        {section.label}
      </p>
      {section.placeholder ? (
        <p className={cn('mt-1 text-xs italic', mutedClass)}>{section.placeholder}</p>
      ) : null}
    </div>
  );
}

export function PageSurface({
  pageId,
  notebookId = '',
  title,
  pageNumber,
  widthMm,
  heightMm,
  backgroundType,
  backgroundColor,
  showPageNumber,
  templateId,
  document,
  documentVersion = 1,
  editorTheme = 'match-app',
  textSize = 'medium',
  validPageIds,
  replaceDocToken = 0,
  editable = false,
  compact = false,
  spreadPosition = 'single',
  isActiveInSpread = false,
  notebookHeader,
  notebookFooter,
  headerOverride,
  footerOverride,
  className,
  onEditorReady,
  onEditorFocus,
  onActivate,
  onDocumentChange,
  onRequestEditMath,
  onRequestLink,
  slashCallbacksRef,
  pageObjects = [],
  selectedObjectIds = [],
  canvasToolSettings,
  snapToGrid = false,
  onSelectObjects,
  onCommitCanvasObjects,
  onFlowImageSelectionChange,
  onImageUploadStateChange,
}: PageSurfaceProps) {
  const resolvedHeader = resolveEffectiveHeaderFooter(notebookHeader, headerOverride);
  const resolvedFooter = resolveEffectiveHeaderFooter(notebookFooter, footerOverride);
  const effectiveBackgroundColor = compact
    ? backgroundColor
    : resolveEditorSurfaceColor(backgroundColor, editorTheme);
  const isDark = isDarkHexColor(effectiveBackgroundColor);
  const isRuled = backgroundType === 'ruled';
  const ruledStepPx = resolveRuledLineStepPx(textSize);
  const ruledOffsetPx = resolveRuledTextOffsetPx(textSize);
  const bgStyle = buildBackgroundStyle(
    backgroundType,
    effectiveBackgroundColor,
    widthMm,
    compact,
    textSize,
  );
  const surfaceBgStyle: React.CSSProperties =
    !compact && isRuled ? { backgroundColor: effectiveBackgroundColor } : bgStyle;
  const writingAreaStyle: React.CSSProperties | undefined =
    !compact && isRuled
      ? ({
          ...bgStyle,
          '--souvenir-rule-step': `${ruledStepPx}px`,
          '--souvenir-rule-offset': `${ruledOffsetPx}px`,
        } as React.CSSProperties)
      : undefined;
  const aspectRatio = `${Math.max(widthMm, 50)} / ${Math.max(heightMm, 50)}`;
  const sections = document?.content ?? [];
  const hasTemplateLayout = sections.length > 0 && templateId !== 'blank';

  if (compact) {
    return (
      <div
        className={cn(
          'relative w-full overflow-hidden rounded-md border shadow-xs',
          isDark ? 'border-white/15 text-white/85' : 'border-slate-900/15 text-slate-800',
          className,
        )}
        style={{ ...bgStyle, aspectRatio }}
        aria-hidden="true"
      >
        <div className="flex h-full flex-col justify-between p-1.5">
          <div className="space-y-1">
            <div
              className={cn('h-1 w-3/4 rounded-full', isDark ? 'bg-white/35' : 'bg-slate-900/20')}
            />
            {templateId === 'cornell_notes' ? (
              <div className="grid grid-cols-[30%_1fr] gap-0.5 pt-0.5">
                <div className="h-6 rounded-[2px] border border-current/20" />
                <div className="h-6 rounded-[2px] border border-current/20" />
              </div>
            ) : templateId === 'weekly_planner' ? (
              <div className="grid grid-cols-4 gap-0.5 pt-0.5">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-4 rounded-[2px] border border-current/20" />
                ))}
              </div>
            ) : templateId === 'todo_list' || templateId === 'daily_planner' ? (
              <div className="space-y-0.5 pt-0.5">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="flex items-center gap-0.5">
                    <span className="size-1 rounded-[1px] border border-current/35" />
                    <span className="h-0.5 flex-1 rounded-full bg-current/20" />
                  </div>
                ))}
              </div>
            ) : null}
          </div>
          {showPageNumber ? (
            <span className="self-end font-mono text-[8px] opacity-60">{pageNumber}</span>
          ) : null}
        </div>
      </div>
    );
  }

  const isSpread = spreadPosition !== 'single';
  const spreadRadiusClass =
    spreadPosition === 'left'
      ? 'rounded-l-xl rounded-r-none border-r-0 shadow-[inset_-18px_0_24px_-18px_rgba(0,0,0,0.22)]'
      : spreadPosition === 'right'
        ? 'rounded-r-xl rounded-l-none border-l-0 shadow-[inset_18px_0_24px_-18px_rgba(0,0,0,0.22)]'
        : 'rounded-lg shadow-[0_18px_45px_-20px_rgba(0,0,0,0.35)]';

  return (
    <div
      data-testid="notebook-page-surface"
      data-editor-theme={editorTheme}
      data-spread-position={spreadPosition}
      onMouseDown={() => onActivate?.()}
      className={cn(
        'relative flex w-full flex-col overflow-visible border transition-[background-color,box-shadow] duration-200',
        isSpread ? 'h-full' : 'mx-auto',
        spreadRadiusClass,
        isSpread && isActiveInSpread && 'ring-1 ring-inset ring-primary/45',
        isDark ? 'border-white/15 text-slate-100' : 'border-slate-900/15 text-slate-900',
        className,
      )}
      style={{
        ...surfaceBgStyle,
        aspectRatio,
        maxWidth: isSpread || widthMm > heightMm ? 'none' : '640px',
      }}
    >
      {/* Header band stays clean above the writing lines */}
      <div className="px-6 pt-5 pb-4 sm:px-10 sm:pt-8">
        {resolvedHeader.visible ? (
          <div
            data-testid="page-custom-header"
            className={cn(
              'mb-2 truncate text-[11px] font-medium tracking-wide',
              resolvedHeader.align === 'center'
                ? 'text-center'
                : resolvedHeader.align === 'right'
                  ? 'text-right'
                  : 'text-left',
              isDark ? 'text-white/55' : 'text-slate-500',
            )}
          >
            {resolvedHeader.text}
          </div>
        ) : null}
        <div
          className={cn(
            'flex items-baseline justify-between gap-3 border-b pb-3',
            isDark ? 'border-white/15' : 'border-slate-900/12',
          )}
        >
          <h2 className="font-serif text-lg font-medium tracking-tight sm:text-xl">{title}</h2>
          <span
            className={cn(
              'shrink-0 font-mono text-[10px] uppercase tracking-wider',
              isDark ? 'text-white/45' : 'text-slate-500',
            )}
          >
            {templateId.replace(/_/g, ' ')}
          </span>
        </div>
      </div>

      {/* Content & template structure layer — ruled lines start at y=0 of this container,
          grows vertically beyond min aspect-ratio so prose is never clipped */}
      <div
        data-testid={isRuled ? 'ruled-writing-area' : undefined}
        className="relative flex min-w-0 flex-1 flex-col px-6 pt-0 pb-6 sm:px-10 sm:pb-10"
        style={writingAreaStyle}
      >
        {!compact && pageId && canvasToolSettings && onSelectObjects && onCommitCanvasObjects ? (
          <HybridCanvasLayer
            notebookId={notebookId}
            pageId={pageId}
            objects={pageObjects}
            layer="behind"
            pageWidthMm={widthMm}
            pageHeightMm={heightMm}
            toolSettings={canvasToolSettings}
            selectedObjectIds={selectedObjectIds}
            snapToGrid={snapToGrid}
            onSelectObjects={onSelectObjects}
            onCommitObjects={onCommitCanvasObjects}
          />
        ) : null}

        {editable && pageId && onDocumentChange ? (
          <div className="relative z-10 flex min-w-0 flex-1 flex-col">
            <NotebookPageEditor
              pageId={pageId}
              document={document}
              documentVersion={documentVersion}
              isDarkSurface={isDark}
              textSize={textSize}
              ruled={isRuled}
              validPageIds={validPageIds}
              replaceDocToken={replaceDocToken}
              onEditorReady={onEditorReady}
              onEditorFocus={onEditorFocus}
              onDocumentChange={onDocumentChange}
              onRequestEditMath={onRequestEditMath}
              onRequestLink={onRequestLink}
              onFlowImageSelectionChange={onFlowImageSelectionChange}
              onImageUploadStateChange={onImageUploadStateChange}
              slashCallbacksRef={slashCallbacksRef}
            />
          </div>
        ) : hasTemplateLayout ? (
          <div className="flex flex-1 flex-col gap-3">
            {sections.map((section) => renderTemplateSection(section, isDark, false))}
          </div>
        ) : (
          <div className="flex flex-1 items-center justify-center">
            <p className={cn('text-center text-xs', isDark ? 'text-white/40' : 'text-slate-400')}>
              Blank page surface ready for writing and drawing in upcoming phases.
            </p>
          </div>
        )}

        {!compact && pageId && canvasToolSettings && onSelectObjects && onCommitCanvasObjects ? (
          <HybridCanvasLayer
            notebookId={notebookId}
            pageId={pageId}
            objects={pageObjects}
            layer="above"
            pageWidthMm={widthMm}
            pageHeightMm={heightMm}
            toolSettings={canvasToolSettings}
            selectedObjectIds={selectedObjectIds}
            snapToGrid={snapToGrid}
            onSelectObjects={onSelectObjects}
            onCommitObjects={onCommitCanvasObjects}
          />
        ) : null}
      </div>

      {showPageNumber || resolvedFooter.visible ? (
        <div
          data-testid="page-number-footer"
          className={cn(
            'flex items-center justify-between gap-3 px-6 pt-2 pb-4 text-xs sm:px-10',
            isDark ? 'text-white/55' : 'text-slate-500',
          )}
        >
          {resolvedFooter.visible ? (
            <span
              data-testid="page-custom-footer"
              className={cn(
                'min-w-0 flex-1 truncate text-[11px]',
                resolvedFooter.align === 'center'
                  ? 'text-center'
                  : resolvedFooter.align === 'right'
                    ? 'text-right'
                    : 'text-left',
              )}
            >
              {resolvedFooter.text}
            </span>
          ) : (
            <span />
          )}
          {showPageNumber ? <span className="shrink-0 font-mono">{pageNumber}</span> : null}
        </div>
      ) : null}
    </div>
  );
}
