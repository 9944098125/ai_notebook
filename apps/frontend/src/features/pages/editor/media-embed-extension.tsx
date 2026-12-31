'use client';

import React, { useRef, useState } from 'react';
import {
  mergeAttributes,
  Node,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from '@tiptap/react';
import {
  Crop,
  ImageIcon,
  Loader2,
  RefreshCw,
  RotateCw,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { uploadAssetFile } from '@/features/assets/api';
import { buildCropClipPath } from '../objects/coordinates';
import type { PageObjectCrop, PageObjectShadow } from '../objects/types';

const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_MEDIA_FILE_BYTES = 10 * 1024 * 1024;
const WIDTH_PRESETS = [25, 50, 75, 100] as const;

export type FlowImageLayout = 'inline' | 'block' | 'wrap-left' | 'wrap-right';
export type FlowImageAlign = 'left' | 'center' | 'right';

export interface MediaEmbedAttrs {
  assetId: string;
  src: string;
  alt: string;
  caption: string;
  widthPercent: number;
  aspectLocked: boolean;
  rotation: number;
  flipX: boolean;
  flipY: boolean;
  crop: PageObjectCrop | null;
  opacity: number;
  borderRadius: number;
  borderWidth: number;
  borderColor: string;
  shadow: PageObjectShadow;
  layout: FlowImageLayout;
  align: FlowImageAlign;
}

const SHADOW_CLASS_MAP: Record<PageObjectShadow, string> = {
  none: '',
  sm: 'shadow-sm',
  md: 'shadow-md',
  lg: 'shadow-xl',
};

export function validateEmbedImageFile(file: File): string | null {
  if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
    return 'Unsupported image format. Please choose JPEG, PNG, or WebP.';
  }
  if (file.size <= 0) {
    return 'Selected image file is empty.';
  }
  if (file.size > MAX_MEDIA_FILE_BYTES) {
    return 'Image exceeds the 10 MB upload limit.';
  }
  return null;
}

declare module '@tiptap/react' {
  interface Commands<ReturnType> {
    mediaEmbed: {
      insertMediaEmbed: (attrs: {
        assetId: string;
        src: string;
        alt?: string;
        caption?: string;
        widthPercent?: number;
        layout?: FlowImageLayout;
      }) => ReturnType;
    };
  }
}

function MediaEmbedNodeView({
  node,
  updateAttributes,
  deleteNode,
  selected,
  editor,
  getPos,
}: NodeViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const src = typeof node.attrs.src === 'string' ? node.attrs.src : '';
  const alt = typeof node.attrs.alt === 'string' ? node.attrs.alt : '';
  const caption = typeof node.attrs.caption === 'string' ? node.attrs.caption : '';
  const widthPercent =
    typeof node.attrs.widthPercent === 'number' &&
    node.attrs.widthPercent >= 10 &&
    node.attrs.widthPercent <= 100
      ? node.attrs.widthPercent
      : 100;
  const rotation = typeof node.attrs.rotation === 'number' ? node.attrs.rotation : 0;
  const flipX = Boolean(node.attrs.flipX);
  const flipY = Boolean(node.attrs.flipY);
  const crop = (node.attrs.crop as PageObjectCrop | null) ?? null;
  const opacity = typeof node.attrs.opacity === 'number' ? node.attrs.opacity : 1;
  const borderRadius = typeof node.attrs.borderRadius === 'number' ? node.attrs.borderRadius : 8;
  const borderWidth = typeof node.attrs.borderWidth === 'number' ? node.attrs.borderWidth : 0;
  const borderColor =
    typeof node.attrs.borderColor === 'string' ? node.attrs.borderColor : 'transparent';
  const shadow = (node.attrs.shadow as PageObjectShadow) ?? 'none';
  const layout = (node.attrs.layout as FlowImageLayout) ?? 'block';
  const align = (node.attrs.align as FlowImageAlign) ?? 'center';

  const handleReplaceFile = async (file: File | undefined) => {
    if (!file) return;
    const validationError = validateEmbedImageFile(file);
    if (validationError) {
      setError(validationError);
      return;
    }

    setError(null);
    setUploading(true);
    try {
      const asset = await uploadAssetFile(file, 'general');
      updateAttributes({
        assetId: asset.id,
        src: asset.optimizedUrl || asset.secureUrl,
        alt: alt || file.name.replace(/\.[^.]+$/, ''),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload replacement image.');
    } finally {
      setUploading(false);
    }
  };

  const handleResizeDrag = (event: React.PointerEvent) => {
    if (!editor.isEditable) return;
    event.preventDefault();
    event.stopPropagation();

    const frame = frameRef.current;
    const parent = frame?.parentElement;
    if (!frame || !parent) return;
    const parentWidth = parent.getBoundingClientRect().width;
    if (parentWidth <= 0) return;

    const startX = event.clientX;
    const startPct = widthPercent;

    const onMove = (moveEvent: PointerEvent) => {
      const deltaPct = ((moveEvent.clientX - startX) / parentWidth) * 100;
      const nextPct = Math.round(Math.max(15, Math.min(100, startPct + deltaPct)));
      updateAttributes({ widthPercent: nextPct });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const wrapperLayoutClass =
    layout === 'wrap-left'
      ? 'float-left mr-4 mb-2 clear-none'
      : layout === 'wrap-right'
        ? 'float-right ml-4 mb-2 clear-none'
        : layout === 'inline'
          ? 'inline-flex align-middle mx-1 my-1'
          : align === 'left'
            ? 'my-3 flex flex-col items-start clear-both'
            : align === 'right'
              ? 'my-3 flex flex-col items-end clear-both'
              : 'my-3 flex flex-col items-center clear-both';

  const clipPath = buildCropClipPath(crop);

  return (
    <NodeViewWrapper
      as={layout === 'inline' ? 'span' : 'div'}
      className={wrapperLayoutClass}
      style={
        layout === 'wrap-left' || layout === 'wrap-right'
          ? { width: `${Math.min(widthPercent, 65)}%`, maxWidth: '65%' }
          : undefined
      }
    >
      <div
        ref={frameRef}
        contentEditable={false}
        onClick={() => {
          const pos = typeof getPos === 'function' ? getPos() : undefined;
          if (typeof pos === 'number') {
            editor.chain().focus().setNodeSelection(pos).run();
          }
        }}
        style={{
          width: layout === 'wrap-left' || layout === 'wrap-right' ? '100%' : `${widthPercent}%`,
          maxWidth: '100%',
        }}
        className={`group relative overflow-visible transition-all ${
          selected ? 'ring-2 ring-primary/60 rounded-lg' : ''
        }`}
      >
        {editor.isEditable ? (
          <div className="absolute right-2 top-2 z-10 flex items-center gap-0.5 rounded-md border border-border/80 bg-background/95 p-1 opacity-0 shadow-sm backdrop-blur transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
            {WIDTH_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => updateAttributes({ widthPercent: preset })}
                className={`cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                  widthPercent === preset
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                }`}
                title={`Set width to ${preset}%`}
              >
                {preset}%
              </button>
            ))}

            <button
              type="button"
              onClick={() => updateAttributes({ rotation: (rotation + 90) % 360 })}
              className="cursor-pointer rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              title="Rotate 90°"
            >
              <RotateCw className="h-3 w-3" />
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
              title="Replace image"
            >
              {uploading ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <RefreshCw className="h-3 w-3" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                const pos = typeof getPos === 'function' ? getPos() : undefined;
                if (typeof pos === 'number') {
                  editor.chain().focus().setNodeSelection(pos).run();
                }
              }}
              className="inline-flex cursor-pointer items-center rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              title="Open image properties"
            >
              <SlidersHorizontal className="h-3 w-3" />
            </button>

            <button
              type="button"
              onClick={() => deleteNode()}
              className="inline-flex cursor-pointer items-center rounded p-1 text-destructive hover:bg-destructive/10"
              title="Remove image"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        ) : null}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            void handleReplaceFile(file);
          }}
        />

        <div
          className={`overflow-hidden ${SHADOW_CLASS_MAP[shadow]}`}
          style={{
            opacity,
            borderRadius: `${borderRadius}px`,
            borderWidth: `${borderWidth}px`,
            borderStyle: borderWidth > 0 ? 'solid' : 'none',
            borderColor,
          }}
        >
          {src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={src}
              alt={alt || caption || 'Embedded notebook image'}
              loading="lazy"
              className="block h-auto w-full object-contain transition-transform"
              style={{
                clipPath,
                transform: `rotate(${rotation}deg) scaleX(${flipX ? -1 : 1}) scaleY(${flipY ? -1 : 1})`,
              }}
            />
          ) : (
            <div className="flex h-36 items-center justify-center gap-2 text-xs text-muted-foreground">
              <ImageIcon className="h-4 w-4" />
              <span>Image unavailable</span>
            </div>
          )}
        </div>

        {selected && editor.isEditable ? (
          <button
            type="button"
            aria-label="Drag to resize image"
            onPointerDown={handleResizeDrag}
            style={{ touchAction: 'none' }}
            className="absolute -right-1.5 bottom-6 z-10 h-4 w-4 cursor-nwse-resize rounded-full border-2 border-primary bg-background shadow"
          />
        ) : null}

        {layout !== 'inline' ? (
          <div className="px-2 py-1">
            {editor.isEditable ? (
              <input
                type="text"
                value={caption}
                maxLength={300}
                placeholder="Add a caption..."
                onChange={(e) => updateAttributes({ caption: e.target.value })}
                className="w-full bg-transparent text-center text-xs text-muted-foreground placeholder:text-muted-foreground/60 focus:text-foreground focus:outline-none"
              />
            ) : caption ? (
              <p className="text-center text-xs text-muted-foreground">{caption}</p>
            ) : null}
            {crop ? (
              <p className="flex items-center justify-center gap-1 text-[10px] text-muted-foreground/70">
                <Crop className="h-2.5 w-2.5" />
                <span>Cropped view</span>
              </p>
            ) : null}
            {error ? (
              <p className="mt-1 text-center text-[11px] text-destructive">{error}</p>
            ) : null}
          </div>
        ) : null}
      </div>
    </NodeViewWrapper>
  );
}

export const MediaEmbed = Node.create({
  name: 'mediaEmbed',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      assetId: { default: null },
      src: { default: '' },
      alt: { default: '' },
      caption: { default: '' },
      widthPercent: { default: 100 },
      aspectLocked: { default: true },
      rotation: { default: 0 },
      flipX: { default: false },
      flipY: { default: false },
      crop: { default: null },
      opacity: { default: 1 },
      borderRadius: { default: 8 },
      borderWidth: { default: 0 },
      borderColor: { default: 'transparent' },
      shadow: { default: 'none' },
      layout: { default: 'block' },
      align: { default: 'center' },
    };
  },

  parseHTML() {
    return [{ tag: 'figure[data-type="media-embed"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    const src = typeof HTMLAttributes.src === 'string' ? HTMLAttributes.src : '';
    const alt = typeof HTMLAttributes.alt === 'string' ? HTMLAttributes.alt : '';
    const caption = typeof HTMLAttributes.caption === 'string' ? HTMLAttributes.caption : '';
    return [
      'figure',
      mergeAttributes(HTMLAttributes, { 'data-type': 'media-embed' }),
      ['img', { src, alt }],
      ['figcaption', {}, caption],
    ];
  },

  addCommands() {
    return {
      insertMediaEmbed:
        (attrs) =>
        ({ commands }) => {
          return commands.insertContent({
            type: this.name,
            attrs: {
              assetId: attrs.assetId,
              src: attrs.src,
              alt: attrs.alt ?? '',
              caption: attrs.caption ?? '',
              widthPercent: attrs.widthPercent ?? 100,
              layout: attrs.layout ?? 'block',
            },
          });
        },
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(MediaEmbedNodeView);
  },
});
