export const PAGE_OBJECT_TYPES = ['image', 'ink', 'shape'] as const;
export type PageObjectType = (typeof PAGE_OBJECT_TYPES)[number];

export const PAGE_OBJECT_INK_TOOLS = ['pen', 'highlighter'] as const;
export type PageObjectInkTool = (typeof PAGE_OBJECT_INK_TOOLS)[number];

export const PAGE_OBJECT_SHAPE_KINDS = ['rect', 'ellipse', 'line', 'arrow'] as const;
export type PageObjectShapeKind = (typeof PAGE_OBJECT_SHAPE_KINDS)[number];

export const PAGE_OBJECT_LAYERS = ['above', 'behind'] as const;
export type PageObjectLayer = (typeof PAGE_OBJECT_LAYERS)[number];

export const PAGE_OBJECT_SHADOWS = ['none', 'sm', 'md', 'lg'] as const;
export type PageObjectShadow = (typeof PAGE_OBJECT_SHADOWS)[number];

export const PAGE_OBJECT_Z_ORDER_ACTIONS = [
  'bring-forward',
  'send-backward',
  'bring-to-front',
  'send-to-back',
] as const;
export type PageObjectZOrderAction = (typeof PAGE_OBJECT_Z_ORDER_ACTIONS)[number];

export const PAGE_OBJECT_MIN_SIZE_MM = 0.5;
export const PAGE_OBJECT_IMAGE_MIN_SIZE_MM = 5;
export const PAGE_OBJECT_MAX_OBJECTS_PER_PAGE = 500;
export const PAGE_OBJECT_MAX_INK_POINTS = 4000;
export const PAGE_OBJECT_MAX_STROKE_WIDTH_MM = 30;
export const PAGE_OBJECT_MIN_STROKE_WIDTH_MM = 0.2;
export const PAGE_OBJECT_MAX_ALT_LENGTH = 240;
export const PAGE_OBJECT_MAX_CAPTION_LENGTH = 300;
