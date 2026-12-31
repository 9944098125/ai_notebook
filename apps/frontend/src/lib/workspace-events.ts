export const WORKSPACE_DATA_CHANGED_EVENT = 'souvenir:workspace-data-changed';

export interface WorkspaceDataChangedDetail {
  scope: 'global' | 'notebook';
  actions?: string[];
  notebookId?: string;
}

/**
 * Broadcasts that Global AI or Notebook AI created, updated, moved, archived,
 * restored, favorited, or deleted workspace resources so mounted views reload
 * without requiring a manual page refresh.
 */
export function emitWorkspaceDataChanged(detail: WorkspaceDataChangedDetail): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<WorkspaceDataChangedDetail>(WORKSPACE_DATA_CHANGED_EVENT, { detail }),
  );
}
