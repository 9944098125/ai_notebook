'use client';

import * as React from 'react';
import { ExternalLink, Link2Off, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { normalizeLinkUrl } from './utils';

interface LinkDialogProps {
  open: boolean;
  initialUrl: string;
  onApply: (url: string) => void;
  onRemove: () => void;
  onClose: () => void;
}

export function LinkDialog(props: LinkDialogProps) {
  if (!props.open) return null;
  return <LinkDialogContent key={props.initialUrl} {...props} />;
}

function LinkDialogContent({ initialUrl, onApply, onRemove, onClose }: LinkDialogProps) {
  const [url, setUrl] = React.useState(initialUrl);
  const [error, setError] = React.useState<string | null>(null);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const normalized = normalizeLinkUrl(url);
    if (!normalized) {
      setError('Enter a valid http:// or https:// URL.');
      return;
    }
    onApply(normalized);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="editor-link-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/60 p-4 backdrop-blur-xs"
    >
      <button
        type="button"
        aria-label="Close link dialog"
        className="fixed inset-0"
        onClick={onClose}
      />
      <form
        onSubmit={handleSubmit}
        className="relative z-10 w-full max-w-md space-y-4 rounded-xl border border-border bg-card p-5 shadow-2xl"
        noValidate
      >
        <div className="flex items-center justify-between">
          <h3 id="editor-link-dialog-title" className="font-serif text-lg font-medium">
            {initialUrl ? 'Edit Link' : 'Insert Link'}
          </h3>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7"
            aria-label="Close"
            onClick={onClose}
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="editor-link-url">Destination URL (HTTP / HTTPS)</Label>
          <Input
            id="editor-link-url"
            type="url"
            autoFocus
            placeholder="https://example.com"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              setError(null);
            }}
          />
          {error ? (
            <p className="text-xs text-destructive" role="alert">
              {error}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-1.5">
            {initialUrl ? (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => {
                    onRemove();
                    onClose();
                  }}
                >
                  <Link2Off className="size-4" aria-hidden="true" />
                  Remove
                </Button>
                <Button asChild type="button" variant="ghost" size="sm">
                  <a href={initialUrl} target="_blank" rel="noopener noreferrer nofollow">
                    <ExternalLink className="size-4" aria-hidden="true" />
                    Open
                  </a>
                </Button>
              </>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" size="sm">
              {initialUrl ? 'Update link' : 'Insert link'}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
