import { apiRequest } from '@/lib/api-client';
import type {
  CreatePageObjectPayload,
  PageObject,
  PageObjectZOrderAction,
  SyncPageObjectsResponse,
  UpdatePageObjectPayload,
} from './types';

function basePath(notebookId: string, pageId: string): string {
  return `/notebooks/${encodeURIComponent(notebookId)}/pages/${encodeURIComponent(pageId)}/objects`;
}

export function listPageObjects(notebookId: string, pageId: string): Promise<PageObject[]> {
  return apiRequest<PageObject[]>(basePath(notebookId, pageId));
}

export function createPageObject(
  notebookId: string,
  pageId: string,
  payload: CreatePageObjectPayload,
): Promise<PageObject> {
  return apiRequest<PageObject>(basePath(notebookId, pageId), {
    method: 'POST',
    body: payload,
  });
}

export function updatePageObject(
  notebookId: string,
  pageId: string,
  objectId: string,
  payload: UpdatePageObjectPayload,
): Promise<PageObject> {
  return apiRequest<PageObject>(`${basePath(notebookId, pageId)}/${encodeURIComponent(objectId)}`, {
    method: 'PATCH',
    body: payload,
  });
}

export function duplicatePageObject(
  notebookId: string,
  pageId: string,
  objectId: string,
): Promise<PageObject> {
  return apiRequest<PageObject>(
    `${basePath(notebookId, pageId)}/${encodeURIComponent(objectId)}/duplicate`,
    { method: 'POST' },
  );
}

export function deletePageObject(
  notebookId: string,
  pageId: string,
  objectId: string,
): Promise<{ message: string; deletedId: string }> {
  return apiRequest<{ message: string; deletedId: string }>(
    `${basePath(notebookId, pageId)}/${encodeURIComponent(objectId)}`,
    { method: 'DELETE' },
  );
}

export function updatePageObjectZOrder(
  notebookId: string,
  pageId: string,
  objectId: string,
  action: PageObjectZOrderAction,
): Promise<PageObject[]> {
  return apiRequest<PageObject[]>(`${basePath(notebookId, pageId)}/z-order`, {
    method: 'PATCH',
    body: { objectId, action },
  });
}

export function syncPageObjects(
  notebookId: string,
  pageId: string,
  objects: PageObject[],
  expectedCanvasRevision: number,
): Promise<SyncPageObjectsResponse> {
  const payloadObjects = objects.map((obj) => ({
    ...(/^[0-9a-fA-F]{24}$/.test(obj.id) ? { id: obj.id } : {}),
    type: obj.type,
    ...(obj.type === 'image' ? { assetId: obj.assetId } : {}),
    xMm: obj.xMm,
    yMm: obj.yMm,
    widthMm: obj.widthMm,
    heightMm: obj.heightMm,
    rotation: obj.rotation,
    zIndex: obj.zIndex,
    layer: obj.layer,
    opacity: obj.opacity,
    flipX: obj.flipX,
    flipY: obj.flipY,
    aspectLocked: obj.aspectLocked,
    crop: obj.crop,
    style: obj.style,
    ...(obj.type === 'ink' && obj.ink ? { ink: obj.ink } : {}),
    ...(obj.type === 'shape' && obj.shape ? { shape: obj.shape } : {}),
    alt: obj.alt,
    caption: obj.caption,
    groupId: obj.groupId,
    locked: obj.locked,
  }));

  return apiRequest<SyncPageObjectsResponse>(`${basePath(notebookId, pageId)}/sync`, {
    method: 'PUT',
    body: {
      objects: payloadObjects,
      expectedCanvasRevision,
    },
  });
}
