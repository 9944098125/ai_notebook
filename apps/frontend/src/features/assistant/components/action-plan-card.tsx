'use client';

import * as React from 'react';
import { CheckCircle2, Loader2, ShieldAlert, XCircle } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { AiActionPlan } from '../types';

interface ActionPlanCardProps {
  plan: AiActionPlan;
  busy: boolean;
  onApprove: (planId: string, selectedActionIds: string[]) => void;
  onCancel: (planId: string) => void;
}

export function ActionPlanCard({ plan, busy, onApprove, onCancel }: ActionPlanCardProps) {
  const [selectedIds, setSelectedIds] = React.useState<string[]>(() =>
    plan.operations.map((op) => op.actionId),
  );

  const isPending = plan.status === 'pending';

  const toggle = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="mt-2 rounded-xl border border-primary/30 bg-background p-3.5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldAlert className="size-4 text-primary" aria-hidden="true" />
          <span className="text-xs font-semibold text-foreground">{plan.title}</span>
        </div>
        <Badge variant="outline" className="text-[10px] capitalize">
          {plan.status.replace('_', ' ')}
        </Badge>
      </div>

      <div className="mt-2.5 space-y-1.5">
        {plan.operations.map((op) => (
          <label
            key={op.actionId}
            className="flex items-start gap-2 rounded-lg border border-border/70 bg-muted/20 p-2 text-xs"
          >
            {isPending ? (
              <input
                type="checkbox"
                checked={selectedIds.includes(op.actionId)}
                onChange={() => toggle(op.actionId)}
                disabled={busy}
                className="mt-0.5 accent-primary"
              />
            ) : op.status === 'completed' ? (
              <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-600" />
            ) : op.status === 'failed' ? (
              <XCircle className="mt-0.5 size-3.5 shrink-0 text-destructive" />
            ) : null}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="secondary" className="text-[10px]">
                  {op.type.replace('_', ' ')}
                </Badge>
                <span className="font-medium text-foreground">{op.target}</span>
              </div>
              <p className="mt-0.5 text-[11px] text-muted-foreground">{op.summary}</p>
              {op.error ? <p className="mt-0.5 text-[11px] text-destructive">{op.error}</p> : null}
            </div>
          </label>
        ))}
      </div>

      {isPending ? (
        <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 text-xs"
            disabled={busy}
            onClick={() => onCancel(plan.id)}
          >
            Cancel plan
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-7 text-xs"
            disabled={busy || selectedIds.length === 0}
            onClick={() => onApprove(plan.id, selectedIds)}
          >
            {busy ? <Loader2 className="mr-1.5 size-3 animate-spin" /> : null}
            Approve &amp; Execute ({selectedIds.length})
          </Button>
        </div>
      ) : null}
    </div>
  );
}
