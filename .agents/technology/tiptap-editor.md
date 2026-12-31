# Tiptap v3 & Notebook Persistence Rules

**Tiptap v3 (`@tiptap/*` ^3.35.3) is mandatory.** Agents MUST NOT replace Tiptap or bypass the page persistence pipeline.

## 1. Document Flow vs. Positioned Canvas

- **Layer A (Document flow)**: Tiptap v3 rich-text JSON (`NotebookPage.document`) supporting headings, paragraphs, lists, task lists, tables, code blocks (`lowlight`), KaTeX math, links, media embeds, reusable blocks, and page breaks.
- **Layer B (Canvas & Objects)**: `PageObject` (`image`, `ink`, `shape`, `text`) stored separately in `page_objects` with canonical millimetre coordinates and `layer` (`above`/`behind`).
- Text edits and AI `page_edit` mutations MUST NOT delete or corrupt `PageObject` canvas items.

## 2. Save, Concurrency & History Pipeline

- All editor mutations MUST go through the live Tiptap `Editor` commands (`editor.chain().focus()...run()`) so `onUpdate` triggers `PageSaveCoordinator`.
- Preserve `expectedRevision` optimistic concurrency (`409 CONFLICT`), `IndexedDbDraftStore` offline/crash recovery (including user-isolated logout draft retention), `PageVersionsService` automatic/named snapshots, and `SearchIndexingService` sync.
- Canvas/handwriting edits MUST go through `CanvasSaveCoordinator` and `IndexedDbCanvasDraftStore`.
