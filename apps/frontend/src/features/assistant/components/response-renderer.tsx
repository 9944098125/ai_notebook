'use client';

import * as React from 'react';
import Link from 'next/link';
import { Check, Copy, ExternalLink, FilePlus2, RotateCcw } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { AiFlashcard, AiMessage, AiQuizQuestion } from '../types';
import { validateSafeMermaid } from '../utils';
import { SpeakResponseButton } from './voice-controls';

interface ResponseRendererProps {
  message: AiMessage;
  onCopy: (text: string) => void;
  onInsertIntoPage?: (text: string) => void;
  onRetry?: () => void;
  onAudioError?: (message: string) => void;
}

function FlashcardsBlock({ cards }: { cards: AiFlashcard[] }) {
  const [flipped, setFlipped] = React.useState<Record<string, boolean>>({});
  return (
    <div className="mt-3 grid gap-2 sm:grid-cols-2">
      {cards.map((card) => {
        const isFlipped = Boolean(flipped[card.id]);
        return (
          <button
            key={card.id}
            type="button"
            onClick={() => setFlipped((prev) => ({ ...prev, [card.id]: !prev[card.id] }))}
            className="cursor-pointer rounded-lg border border-border bg-background p-3 text-left transition-colors hover:border-primary/50"
          >
            <div className="flex items-center justify-between text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
              <span>{isFlipped ? 'Answer' : 'Prompt'}</span>
              <span>Click to flip</span>
            </div>
            <p className="mt-1.5 text-xs font-medium text-foreground">
              {isFlipped ? card.back : card.front}
            </p>
            {!isFlipped && card.hint ? (
              <p className="mt-1 text-[11px] text-muted-foreground">Hint: {card.hint}</p>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

function QuizBlock({ questions }: { questions: AiQuizQuestion[] }) {
  const [selected, setSelected] = React.useState<Record<string, string>>({});
  const [revealed, setRevealed] = React.useState<Record<string, boolean>>({});

  return (
    <div className="mt-3 space-y-2.5">
      {questions.map((q, idx) => {
        const chosen = selected[q.id];
        const isRevealed = Boolean(revealed[q.id]);
        return (
          <div key={q.id} className="rounded-lg border border-border bg-background p-3">
            <p className="text-xs font-semibold text-foreground">
              {idx + 1}. {q.question}
            </p>
            {q.options.length > 0 ? (
              <div className="mt-2 space-y-1">
                {q.options.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setSelected((prev) => ({ ...prev, [q.id]: opt }))}
                    className={`flex w-full cursor-pointer items-center justify-between rounded border px-2.5 py-1.5 text-left text-xs transition-colors ${
                      chosen === opt
                        ? 'border-primary bg-primary/10 text-foreground'
                        : 'border-border/70 hover:bg-accent/40'
                    }`}
                  >
                    <span>{opt}</span>
                    {isRevealed && opt === q.correctAnswer ? (
                      <Check className="size-3.5 text-emerald-600" />
                    ) : null}
                  </button>
                ))}
              </div>
            ) : null}
            <div className="mt-2 flex items-center justify-between">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-[11px]"
                onClick={() => setRevealed((prev) => ({ ...prev, [q.id]: !prev[q.id] }))}
              >
                {isRevealed ? 'Hide answer' : 'Check answer'}
              </Button>
            </div>
            {isRevealed ? (
              <div className="mt-2 rounded bg-muted/40 p-2 text-[11px] text-muted-foreground">
                <p className="font-semibold text-foreground">Answer: {q.correctAnswer}</p>
                {q.explanation ? <p className="mt-0.5">{q.explanation}</p> : null}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function SafeTextLines({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5 text-sm leading-relaxed text-foreground">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1" />;
        if (trimmed.startsWith('### ')) {
          return (
            <h4 key={i} className="pt-1 text-sm font-semibold">
              {trimmed.slice(4)}
            </h4>
          );
        }
        if (trimmed.startsWith('## ')) {
          return (
            <h3 key={i} className="pt-1.5 text-base font-semibold">
              {trimmed.slice(3)}
            </h3>
          );
        }
        if (trimmed.startsWith('# ')) {
          return (
            <h2 key={i} className="pt-1.5 text-lg font-semibold">
              {trimmed.slice(2)}
            </h2>
          );
        }
        return (
          <p key={i} className="whitespace-pre-wrap break-words">
            {line}
          </p>
        );
      })}
    </div>
  );
}

function sanitizeDisplayContent(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('```json')) {
    return raw;
  }
  const stripped = trimmed
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  if (!stripped.startsWith('{')) return raw;
  try {
    const parsed: unknown = JSON.parse(stripped);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const rec = parsed as Record<string, unknown>;
      if (typeof rec.summary === 'string' && rec.summary.trim()) {
        return rec.summary.trim();
      }
      if (typeof rec.explanation === 'string' && rec.explanation.trim()) {
        return rec.explanation.trim();
      }
      if (Array.isArray(rec.operations) && rec.operations.length === 0) {
        return 'No workspace changes were made because no supported action was identified.';
      }
    }
  } catch {
    return raw;
  }
  return raw;
}

export function ResponseRenderer({
  message,
  onCopy,
  onInsertIntoPage,
  onRetry,
  onAudioError,
}: ResponseRendererProps) {
  const structured = message.structuredData;
  const displayContent = React.useMemo(
    () => sanitizeDisplayContent(message.content),
    [message.content],
  );
  const mermaidCode =
    structured?.kind === 'diagram' &&
    typeof structured.mermaid === 'string' &&
    validateSafeMermaid(structured.mermaid)
      ? structured.mermaid
      : null;

  const insertableText = React.useMemo(() => {
    if (structured?.kind === 'flashcards' && Array.isArray(structured.cards)) {
      return structured.cards.map((c) => `## ${c.front}\n${c.back}`).join('\n\n');
    }
    if (
      (structured?.kind === 'quiz' || structured?.kind === 'practice_questions') &&
      Array.isArray(structured.questions)
    ) {
      return structured.questions
        .map((q, i) => `${i + 1}. ${q.question}\nAnswer: ${q.correctAnswer}`)
        .join('\n\n');
    }
    if (mermaidCode) {
      return `\`\`\`mermaid\n${mermaidCode}\n\`\`\``;
    }
    return displayContent;
  }, [displayContent, mermaidCode, structured]);

  return (
    <div className="space-y-2">
      <SafeTextLines text={displayContent} />

      {structured?.kind === 'flashcards' && Array.isArray(structured.cards) ? (
        <FlashcardsBlock cards={structured.cards} />
      ) : null}

      {(structured?.kind === 'quiz' || structured?.kind === 'practice_questions') &&
      Array.isArray(structured.questions) ? (
        <QuizBlock questions={structured.questions} />
      ) : null}

      {mermaidCode ? (
        <div className="mt-2 rounded-lg border border-border bg-muted/30 p-3">
          <div className="mb-1.5 flex items-center justify-between">
            <Badge variant="outline" className="text-[10px]">
              Validated Mermaid Diagram
            </Badge>
          </div>
          <pre className="overflow-x-auto font-mono text-xs text-foreground">{mermaidCode}</pre>
        </div>
      ) : null}

      {Array.isArray(structured?.relatedNotes) && structured.relatedNotes.length > 0 ? (
        <div className="mt-2 space-y-1.5 rounded-lg border border-border/80 bg-background/80 p-2.5">
          <p className="text-[11px] font-semibold text-muted-foreground">
            Related Notes (from your workspace search)
          </p>
          <div className="space-y-1">
            {structured.relatedNotes.map((note) => (
              <Link
                key={note.id}
                href={note.href}
                className="flex items-center justify-between gap-2 rounded px-2 py-1 text-xs hover:bg-accent/50"
              >
                <span className="truncate font-medium text-primary">{note.title}</span>
                <ExternalLink className="size-3 shrink-0 text-muted-foreground" />
              </Link>
            ))}
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 gap-1 px-2 text-[11px]"
          onClick={() => onCopy(insertableText)}
        >
          <Copy className="size-3" aria-hidden="true" />
          Copy
        </Button>
        <SpeakResponseButton text={message.content} onError={onAudioError} />
        {onInsertIntoPage ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 gap-1 px-2 text-[11px]"
            onClick={() => onInsertIntoPage(insertableText)}
          >
            <FilePlus2 className="size-3" aria-hidden="true" />
            Insert into page
          </Button>
        ) : null}
        {onRetry ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 gap-1 px-2 text-[11px]"
            onClick={onRetry}
          >
            <RotateCcw className="size-3" aria-hidden="true" />
            Regenerate
          </Button>
        ) : null}
        {message.model ? (
          <span className="ml-auto text-[10px] text-muted-foreground">
            {message.model}
            {message.usage ? ` · ${message.usage.totalTokens} tokens` : ''}
          </span>
        ) : null}
      </div>
    </div>
  );
}
