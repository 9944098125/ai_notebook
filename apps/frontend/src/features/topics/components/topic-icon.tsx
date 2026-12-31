import {
  BookOpen,
  Briefcase,
  Calculator,
  Code2,
  FlaskConical,
  FolderKanban,
  Globe,
  Heart,
  Palette,
  Star,
} from 'lucide-react';

import type { TopicIconKey } from '../types';

const ICON_MAP: Record<TopicIconKey, typeof FolderKanban> = {
  folder: FolderKanban,
  book: BookOpen,
  flask: FlaskConical,
  code: Code2,
  calculator: Calculator,
  globe: Globe,
  palette: Palette,
  briefcase: Briefcase,
  heart: Heart,
  star: Star,
};

export function TopicIcon({ icon, className }: { icon: TopicIconKey; className?: string }) {
  const Icon = ICON_MAP[icon] ?? FolderKanban;
  return <Icon className={className} aria-hidden="true" />;
}
