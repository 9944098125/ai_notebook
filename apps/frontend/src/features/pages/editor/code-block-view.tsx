'use client';

import React, { useState } from 'react';
import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight';
import {
  NodeViewContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from '@tiptap/react';
import { Check, Copy } from 'lucide-react';
import { common, createLowlight } from 'lowlight';

export const CODE_BLOCK_LANGUAGES = [
  { value: 'plaintext', label: 'Plain text' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'typescript', label: 'TypeScript' },
  { value: 'html', label: 'HTML' },
  { value: 'css', label: 'CSS' },
  { value: 'json', label: 'JSON' },
  { value: 'python', label: 'Python' },
  { value: 'bash', label: 'Bash' },
  { value: 'sql', label: 'SQL' },
] as const;

export const ALLOWED_CODE_LANGUAGE_VALUES = new Set<string>(
  CODE_BLOCK_LANGUAGES.map((item) => item.value),
);

const lowlight = createLowlight(common);
lowlight.registerAlias({ xml: ['html'] });

function CodeBlockNodeView({ node, updateAttributes, editor }: NodeViewProps) {
  const [copied, setCopied] = useState(false);
  const rawLang = typeof node.attrs.language === 'string' ? node.attrs.language : 'plaintext';
  const language = ALLOWED_CODE_LANGUAGE_VALUES.has(rawLang) ? rawLang : 'plaintext';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(node.textContent);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts; ignore safely.
    }
  };

  return (
    <NodeViewWrapper className="souvenir-code-block-wrapper my-3 overflow-hidden rounded-lg border border-border/80 bg-zinc-950 text-zinc-100">
      <div
        contentEditable={false}
        className="flex items-center justify-between gap-2 border-b border-zinc-800 bg-zinc-900/90 px-3 py-1.5 text-xs text-zinc-300"
      >
        <select
          aria-label="Code language"
          value={language}
          disabled={!editor.isEditable}
          onChange={(e) => updateAttributes({ language: e.target.value })}
          className="cursor-pointer rounded border border-zinc-700 bg-zinc-800 px-2 py-0.5 text-[11px] font-medium text-zinc-100 focus:outline-none focus:ring-1 focus:ring-primary"
        >
          {CODE_BLOCK_LANGUAGES.map((lang) => (
            <option key={lang.value} value={lang.value}>
              {lang.label}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex cursor-pointer items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-white"
          title="Copy code"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-emerald-400" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="m-0 overflow-x-auto p-3 font-mono text-[13px] leading-relaxed">
        <NodeViewContent as="div" className="outline-none" />
      </pre>
    </NodeViewWrapper>
  );
}

export const SouvenirCodeBlock = CodeBlockLowlight.extend({
  addNodeView() {
    return ReactNodeViewRenderer(CodeBlockNodeView);
  },
}).configure({
  lowlight,
  defaultLanguage: 'plaintext',
});
