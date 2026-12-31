export type DisplayUnit = 'mm' | 'cm' | 'in';
export type PageOrientation = 'portrait' | 'landscape';
export type PageBackgroundType = 'plain' | 'ruled' | 'grid';
export type PageSizePresetId = 'a4' | 'a5' | 'letter' | 'legal' | 'custom';
export type PageTemplateId =
  | 'blank'
  | 'ruled'
  | 'grid'
  | 'cornell_notes'
  | 'meeting_notes'
  | 'study_notes'
  | 'daily_planner'
  | 'weekly_planner'
  | 'todo_list';

export interface PageDocumentSection {
  id: string;
  kind: 'heading' | 'region' | 'checklist' | 'schedule' | 'columns' | 'meta';
  label: string;
  placeholder?: string;
  items?: string[];
  columns?: string[];
}

export interface PageStructuredDocument {
  type: 'doc';
  version: number;
  content: PageDocumentSection[];
}

export interface PageTemplatePreviewMeta {
  layout:
    'blank' | 'ruled' | 'grid' | 'cornell' | 'meeting' | 'study' | 'daily' | 'weekly' | 'todo';
  accent: string;
  badge: string;
}

export interface PageTemplate {
  id: PageTemplateId;
  name: string;
  description: string;
  defaultWidth: number;
  defaultHeight: number;
  unit: 'mm';
  defaultOrientation: PageOrientation;
  defaultBackgroundType: PageBackgroundType;
  defaultBackgroundColor: string;
  defaultDocument: PageStructuredDocument;
  preview: PageTemplatePreviewMeta;
}

export interface NotebookPageSummary {
  id: string;
  notebookId: string;
  title: string;
  pageNumber: number;
  templateId: PageTemplateId;
  documentVersion: number;
  revision: number;
  canvasRevision?: number;
  width: number;
  height: number;
  unit: 'mm';
  orientation: PageOrientation;
  backgroundType: PageBackgroundType;
  backgroundColor: string;
  showPageNumber: boolean;
  headerOverride?: PageHeaderFooterOverride;
  footerOverride?: PageHeaderFooterOverride;
  createdAt: string;
  updatedAt: string;
}

export type PageHeaderFooterOverrideMode = 'inherit' | 'custom' | 'none';
export type PageHeaderFooterAlign = 'left' | 'center' | 'right';

export interface PageHeaderFooterOverride {
  mode: PageHeaderFooterOverrideMode;
  text: string;
  align: PageHeaderFooterAlign;
}

export interface NotebookPageSearchMatch {
  pageId: string;
  pageNumber: number;
  title: string;
  matchCount: number;
  snippet: string;
}

export interface NotebookPageSearchResponse {
  query: string;
  totalMatches: number;
  matches: NotebookPageSearchMatch[];
}

export interface NotebookPage extends NotebookPageSummary {
  document: PageStructuredDocument;
}

export interface CreatePagePayload {
  title?: string;
  templateId: PageTemplateId;
  width?: number;
  height?: number;
  orientation?: PageOrientation;
  backgroundType?: PageBackgroundType;
  backgroundColor?: string;
  showPageNumber?: boolean;
}

export interface UpdatePageSettingsPayload {
  title?: string;
  width?: number;
  height?: number;
  orientation?: PageOrientation;
  backgroundType?: PageBackgroundType;
  backgroundColor?: string;
  showPageNumber?: boolean;
  headerOverride?: PageHeaderFooterOverride;
  footerOverride?: PageHeaderFooterOverride;
  expectedRevision?: number;
}

export interface RevisionConflictMetadata {
  conflictType: 'REVISION_CONFLICT';
  pageId: string;
  expectedRevision: number;
  currentRevision: number;
}

export type PageVersionSnapshotType = 'automatic' | 'named';
export type PageVersionReason = 'auto_edit' | 'checkpoint' | 'pre_restore' | 'settings_change';

export interface PageVersionSettings {
  title: string;
  width: number;
  height: number;
  unit: 'mm';
  orientation: PageOrientation;
  backgroundType: PageBackgroundType;
  backgroundColor: string;
  showPageNumber: boolean;
  headerOverride?: PageHeaderFooterOverride;
  footerOverride?: PageHeaderFooterOverride;
}

export interface PageVersionSummary {
  id: string;
  notebookId: string;
  pageId: string;
  sourceRevision: number;
  snapshotType: PageVersionSnapshotType;
  reason: PageVersionReason;
  label: string | null;
  documentVersion: number;
  settings: PageVersionSettings;
  createdAt: string;
}

export interface PageVersion extends PageVersionSummary {
  document: PageStructuredDocument;
}

export interface PageVersionListResponse {
  items: PageVersionSummary[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
}

export interface RestorePageVersionResponse {
  page: NotebookPage;
  restoredFromVersionId: string;
  preRestoreVersionId: string | null;
}
