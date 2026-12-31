import Link from 'next/link';
import {
  Archive,
  ArchiveRestore,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Pencil,
  Trash2,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { formatWithPreferences } from '@/features/settings/constants';
import type { UserPreferences } from '@/features/settings/types';
import { cn } from '@/lib/utils';
import { getTopicColorMeta, TOPIC_STATUS_META } from '../constants';
import type { Topic } from '../types';
import { TopicIcon } from './topic-icon';

interface TopicCardProps {
  topic: Topic;
  regional: UserPreferences['regional'];
  busy?: boolean;
  onEdit: (topic: Topic) => void;
  onArchiveToggle: (topic: Topic) => void;
  onDelete: (topic: Topic) => void;
}

export function TopicCard({
  topic,
  regional,
  busy = false,
  onEdit,
  onArchiveToggle,
  onDelete,
}: TopicCardProps) {
  const statusMeta = TOPIC_STATUS_META[topic.status];
  const colorMeta = getTopicColorMeta(topic.color);

  return (
    <Card className="flex h-full flex-col transition-colors hover:border-primary/35">
      <CardContent className="flex flex-1 flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span
              className={cn(
                'flex size-10 shrink-0 items-center justify-center rounded-lg',
                colorMeta.badgeClass,
              )}
            >
              <TopicIcon icon={topic.icon} className="size-5" />
            </span>
            <div className="min-w-0">
              <Link
                href={`/topics/${topic.id}`}
                className="line-clamp-1 font-serif text-lg font-medium tracking-tight hover:text-primary"
              >
                {topic.title}
              </Link>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <Badge className={statusMeta.className}>{statusMeta.label}</Badge>
                {topic.isArchived ? <Badge variant="outline">Archived</Badge> : null}
              </div>
            </div>
          </div>

          <Button asChild variant="ghost" size="icon" aria-label={`Open ${topic.title}`}>
            <Link href={`/topics/${topic.id}`}>
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>

        <p className="line-clamp-2 flex-1 text-sm leading-relaxed text-muted-foreground">
          {topic.description || 'No description added yet.'}
        </p>

        {topic.tags.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {topic.tags.slice(0, 4).map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-border/80 bg-background/70 px-2 py-0.5 text-[11px] text-muted-foreground"
              >
                #{tag}
              </span>
            ))}
            {topic.tags.length > 4 ? (
              <span className="px-1 text-[11px] text-muted-foreground">
                +{topic.tags.length - 4}
              </span>
            ) : null}
          </div>
        ) : null}

        <div className="space-y-1 border-t border-border/70 pt-3 text-xs text-muted-foreground">
          <p className="flex items-center gap-1.5">
            <Calendar className="size-3.5 shrink-0" aria-hidden="true" />
            <span>Started {formatWithPreferences(topic.startDate, regional)}</span>
          </p>
          {topic.targetDate ? (
            <p className="pl-5">Target: {formatWithPreferences(topic.targetDate, regional)}</p>
          ) : null}
          {topic.completedAt ? (
            <p className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
              <span>Completed {formatWithPreferences(topic.completedAt, regional)}</span>
            </p>
          ) : null}
          <p className="pl-5 text-[11px]">
            Updated {formatWithPreferences(topic.updatedAt, regional)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 border-t border-border/70 pt-3">
          <Button asChild variant="outline" size="sm">
            <Link href={`/topics/${topic.id}`}>Open</Link>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => onEdit(topic)}
          >
            <Pencil className="size-3.5" aria-hidden="true" />
            Edit
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => onArchiveToggle(topic)}
          >
            {topic.isArchived ? (
              <>
                <ArchiveRestore className="size-3.5" aria-hidden="true" />
                Restore
              </>
            ) : (
              <>
                <Archive className="size-3.5" aria-hidden="true" />
                Archive
              </>
            )}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={busy}
            className="ml-auto text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={() => onDelete(topic)}
          >
            <Trash2 className="size-3.5" aria-hidden="true" />
            Delete
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
