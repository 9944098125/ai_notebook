export type PageObjectType = 'image' | 'ink' | 'shape';
export type PageObjectInkTool = 'pen' | 'highlighter';
export type PageObjectShapeKind = 'rect' | 'ellipse' | 'line' | 'arrow';
export type PageObjectLayer = 'above' | 'behind';
export type PageObjectShadow = 'none' | 'sm' | 'md' | 'lg';
export type PageObjectZOrderAction =
  'bring-forward' | 'send-backward' | 'bring-to-front' | 'send-to-back';

export type CanvasToolId =
  | 'select'
  | 'pen'
  | 'highlighter'
  | 'eraser-stroke'
  | 'eraser-partial'
  | 'shape-rect'
  | 'shape-ellipse'
  | 'shape-line'
  | 'shape-arrow'
  | 'lasso';

export interface PageObjectCrop {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PageObjectStyle {
  borderRadius: number;
  borderWidth: number;
  borderColor: string;
  shadow: PageObjectShadow;
}

export interface PageObjectInkPoint {
  xMm: number;
  yMm: number;
  p?: number;
  tx?: number;
  ty?: number;
}

export interface PageObjectInk {
  tool: PageObjectInkTool;
  color: string;
  strokeWidthMm: number;
  points: PageObjectInkPoint[];
}

export interface PageObjectShape {
  kind: PageObjectShapeKind;
  strokeColor: string;
  strokeWidthMm: number;
  fillColor: string;
  cornerRadiusMm?: number;
}

export interface PageObject {
  id: string;
  notebookId: string;
  pageId: string;
  type: PageObjectType;
  assetId: string | null;
  src: string;
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
  rotation: number;
  zIndex: number;
  layer: PageObjectLayer;
  opacity: number;
  flipX: boolean;
  flipY: boolean;
  aspectLocked: boolean;
  crop: PageObjectCrop | null;
  style: PageObjectStyle;
  ink?: PageObjectInk | null;
  shape?: PageObjectShape | null;
  alt: string;
  caption: string;
  groupId: string | null;
  locked: boolean;
  revision: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePageObjectPayload {
  type?: PageObjectType;
  assetId?: string;
  xMm?: number;
  yMm?: number;
  widthMm?: number;
  heightMm?: number;
  rotation?: number;
  layer?: PageObjectLayer;
  opacity?: number;
  ink?: PageObjectInk;
  shape?: PageObjectShape;
  alt?: string;
  caption?: string;
  groupId?: string | null;
}

export interface UpdatePageObjectPayload {
  assetId?: string;
  xMm?: number;
  yMm?: number;
  widthMm?: number;
  heightMm?: number;
  rotation?: number;
  zIndex?: number;
  layer?: PageObjectLayer;
  opacity?: number;
  flipX?: boolean;
  flipY?: boolean;
  aspectLocked?: boolean;
  crop?: PageObjectCrop | null;
  style?: Partial<PageObjectStyle>;
  ink?: PageObjectInk;
  shape?: PageObjectShape;
  alt?: string;
  caption?: string;
  groupId?: string | null;
  locked?: boolean;
  expectedRevision?: number;
}

export interface SyncPageObjectsResponse {
  canvasRevision: number;
  objects: PageObject[];
}
