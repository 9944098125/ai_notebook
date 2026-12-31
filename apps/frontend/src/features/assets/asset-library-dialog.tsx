'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ImagePlus, Loader2, Search, Trash2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { deleteUnusedAsset, listAssets, uploadAssetFile } from './api';
import type { AssetSummary } from './types';

interface AssetLibraryDialogProps {
  open: boolean;
  mode: 'insert-flow' | 'insert-floating' | 'replace';
  onClose: () => void;
  onSelectAsset: (asset: AssetSummary, insertAs: 'flow' | 'floating') => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AssetLibraryDialog({
  open,
  mode,
  onClose,
  onSelectAsset,
}: AssetLibraryDialogProps) {
  const [assets, setAssets] = useState<AssetSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [search, setSearch] = useState('');
  const [formatFilter, setFormatFilter] = useState<'all' | 'jpg' | 'png' | 'webp'>('all');
  const [selected, setSelected] = useState<AssetSummary | null>(null);
  const [busyDeleteId, setBusyDeleteId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const load = useCallback(async (targetPage: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await listAssets({ page: targetPage, limit: 12, resourceType: 'image' });
      setAssets(res.items.filter((a) => a.status !== 'deleted'));
      setHasMore(res.hasMore);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load asset library.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      void load(page);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [open, page, load]);

  const handleUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const uploaded = await uploadAssetFile(file, 'general');
      setAssets((prev) => [uploaded, ...prev.filter((a) => a.id !== uploaded.id)]);
      setSelected(uploaded);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteUnused = async (asset: AssetSummary) => {
    setBusyDeleteId(asset.id);
    setError(null);
    try {
      await deleteUnusedAsset(asset.id);
      setAssets((prev) => prev.filter((a) => a.id !== asset.id));
      if (selected?.id === asset.id) setSelected(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cannot delete referenced asset.');
    } finally {
      setBusyDeleteId(null);
    }
  };

  const filtered = assets.filter((asset) => {
    if (formatFilter !== 'all' && (asset.format ?? '').toLowerCase() !== formatFilter) {
      return false;
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        asset.id.toLowerCase().includes(q) ||
        (asset.format ?? '').toLowerCase().includes(q) ||
        asset.publicId.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <Dialog open={open} onOpenChange={(next) => (!next ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ImagePlus className="h-4 w-4 text-primary" />
            <span>{mode === 'replace' ? 'Replace Image from Library' : 'Image Asset Library'}</span>
          </DialogTitle>
          <DialogDescription>
            Reuse uploaded images across pages without duplicating storage, or upload a new image.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[180px] flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by format or asset ID..."
              className="w-full rounded-md border border-input bg-background py-1.5 pl-8 pr-3 text-xs"
            />
          </div>

          <div className="flex items-center gap-1 rounded-md border border-border p-0.5 text-[11px]">
            {(['all', 'jpg', 'png', 'webp'] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setFormatFilter(fmt)}
                className={`cursor-pointer rounded px-2 py-1 uppercase transition-colors ${
                  formatFilter === fmt
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {fmt}
              </button>
            ))}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              void handleUpload(f);
            }}
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="cursor-pointer gap-1.5"
          >
            {uploading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Upload className="h-3.5 w-3.5" />
            )}
            <span>Upload New</span>
          </Button>
        </div>

        {error ? (
          <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-1.5 text-xs text-destructive">
            {error}
          </p>
        ) : null}

        <div className="grid max-h-[340px] grid-cols-2 gap-3 overflow-y-auto py-1 sm:grid-cols-3 md:grid-cols-4">
          {loading ? (
            <div className="col-span-full flex items-center justify-center py-12 text-xs text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading image library...
            </div>
          ) : filtered.length === 0 ? (
            <div className="col-span-full rounded-lg border border-dashed border-border py-12 text-center text-xs text-muted-foreground">
              No matching images found. Upload an image above to get started.
            </div>
          ) : (
            filtered.map((asset) => {
              const isSelected = selected?.id === asset.id;
              return (
                <div
                  key={asset.id}
                  onClick={() => setSelected(asset)}
                  className={`group relative flex cursor-pointer flex-col overflow-hidden rounded-lg border bg-muted/20 transition-all ${
                    isSelected ? 'border-primary ring-2 ring-primary/30' : 'border-border/70'
                  }`}
                >
                  <div className="aspect-square w-full overflow-hidden bg-muted/40">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={asset.thumbnailUrl || asset.secureUrl}
                      alt={`Asset ${asset.format ?? 'image'}`}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform group-hover:scale-105"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-1 px-2 py-1.5 text-[10px] text-muted-foreground">
                    <span className="truncate font-mono uppercase">
                      {asset.format ?? 'img'} · {formatBytes(asset.fileSize)}
                    </span>
                    <span title="Active references">{asset.refCount} refs</span>
                  </div>
                  {asset.refCount === 0 ? (
                    <button
                      type="button"
                      disabled={busyDeleteId === asset.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDeleteUnused(asset);
                      }}
                      className="absolute right-1.5 top-1.5 cursor-pointer rounded bg-background/90 p-1 text-destructive opacity-0 shadow-sm transition-opacity hover:bg-destructive hover:text-destructive-foreground group-hover:opacity-100"
                      title="Delete unused asset"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  ) : null}
                </div>
              );
            })
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-7 cursor-pointer px-2 text-xs"
            >
              Prev
            </Button>
            <span>Page {page}</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!hasMore || loading}
              onClick={() => setPage((p) => p + 1)}
              className="h-7 cursor-pointer px-2 text-xs"
            >
              Next
            </Button>
          </div>

          <div className="flex items-center gap-2">
            {selected ? (
              <span className="hidden text-[11px] text-muted-foreground sm:inline">
                {selected.width && selected.height
                  ? `${selected.width}×${selected.height}px`
                  : 'Image'}{' '}
                · {selected.refCount} ref(s)
              </span>
            ) : null}
            {mode === 'replace' ? (
              <Button
                type="button"
                size="sm"
                disabled={!selected}
                onClick={() => {
                  if (selected) {
                    onSelectAsset(selected, 'flow');
                    onClose();
                  }
                }}
                className="cursor-pointer"
              >
                Use Selected Image
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!selected}
                  onClick={() => {
                    if (selected) {
                      onSelectAsset(selected, 'flow');
                      onClose();
                    }
                  }}
                  className="cursor-pointer"
                >
                  Insert in Text Flow
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={!selected}
                  onClick={() => {
                    if (selected) {
                      onSelectAsset(selected, 'floating');
                      onClose();
                    }
                  }}
                  className="cursor-pointer"
                >
                  Insert Floating (mm)
                </Button>
              </>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
