import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { type Model, Types } from 'mongoose';

import { ApiErrorCode, AppException } from '../../common/exceptions/error-codes';
import { Notebook } from '../notebooks/schemas/notebook.schema';
import { PageObject } from '../page-objects/schemas/page-object.schema';
import { NotebookPage } from '../pages/schemas/notebook-page.schema';
import { extractSearchableFieldsFromDocument } from '../search/utils/search-text.util';
import { Topic } from '../topics/schemas/topic.schema';
import { AI_MAX_CONTEXT_CHARS, type AiScope } from './ai.constants';
import type { AiContextDisclosureDto, AiContextSelectionDto } from './dto/ai.dto';
import {
  extractStructuredTiptapOutline,
  resolveReferencedPageIds,
} from './utils/ai-context-extractor.util';

export interface AssembledAiContext {
  contextText: string;
  disclosure: AiContextDisclosureDto;
}

function toObjectId(id: string, fieldName: string): Types.ObjectId {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppException(
      ApiErrorCode.VALIDATION_ERROR,
      `Invalid ${fieldName} format.`,
      HttpStatus.BAD_REQUEST,
    );
  }
  return new Types.ObjectId(id);
}

@Injectable()
export class AiContextService {
  constructor(
    @InjectModel(Topic.name) private readonly topicModel: Model<Topic>,
    @InjectModel(Notebook.name) private readonly notebookModel: Model<Notebook>,
    @InjectModel(NotebookPage.name) private readonly pageModel: Model<NotebookPage>,
    @InjectModel(PageObject.name) private readonly pageObjectModel: Model<PageObject>,
  ) {}

  async assembleContext(
    ownerId: string,
    selection?: AiContextSelectionDto,
    scope: AiScope = 'global',
    scopedNotebookId?: string | null,
    prompt?: string,
  ): Promise<AssembledAiContext> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const topicIds = Array.from(new Set(selection?.topicIds ?? []));
    const notebookIds = Array.from(new Set(selection?.notebookIds ?? []));
    const explicitPageIds = Array.from(new Set(selection?.pageIds ?? []));
    const activePageId = selection?.activePageId ?? null;
    const includeImages = Boolean(selection?.includeImages);
    const hasSelectedText = Boolean(selection?.selectedText?.trim());

    if (
      scope === 'global' &&
      (explicitPageIds.length > 0 || hasSelectedText || includeImages || Boolean(activePageId))
    ) {
      throw new AppException(
        ApiErrorCode.FORBIDDEN,
        'Global Assistant cannot access individual notebook page contents, selected text, or page images. Use the Notebook Assistant inside that notebook.',
        HttpStatus.FORBIDDEN,
      );
    }

    if (scope === 'notebook') {
      if (!scopedNotebookId) {
        throw new AppException(
          ApiErrorCode.VALIDATION_ERROR,
          'Notebook Assistant requires a valid notebookId.',
          HttpStatus.BAD_REQUEST,
        );
      }
      if (topicIds.length > 0) {
        throw new AppException(
          ApiErrorCode.FORBIDDEN,
          'Notebook Assistant is scoped to the active notebook and cannot load global topics.',
          HttpStatus.FORBIDDEN,
        );
      }
      if (notebookIds.some((id) => id !== scopedNotebookId)) {
        throw new AppException(
          ApiErrorCode.FORBIDDEN,
          'Notebook Assistant cannot access other notebooks.',
          HttpStatus.FORBIDDEN,
        );
      }
    }

    const sections: string[] = [];
    let remaining = AI_MAX_CONTEXT_CHARS;
    let truncated = false;

    const appendSection = (header: string, body: string) => {
      if (!body.trim() || remaining <= 0) {
        if (body.trim()) truncated = true;
        return;
      }
      const chunk = `[${header}]\n${body.trim()}`;
      if (chunk.length <= remaining) {
        sections.push(chunk);
        remaining -= chunk.length + 2;
      } else {
        sections.push(`${chunk.slice(0, Math.max(0, remaining - 1))}…`);
        remaining = 0;
        truncated = true;
      }
    };

    const disclosedTopics: Array<{ id: string; title: string }> = [];
    const disclosedNotebooks: Array<{ id: string; title: string }> = [];
    const disclosedPages: Array<{
      id: string;
      notebookId: string;
      title: string;
      pageNumber: number;
    }> = [];

    // 1. Topics (Global scope metadata only).
    if (topicIds.length > 0) {
      const topicOids = topicIds.map((id) => toObjectId(id, 'topicId'));
      const topics = await this.topicModel
        .find({ _id: { $in: topicOids }, ownerId: ownerOid })
        .select('_id title description tags status')
        .lean()
        .exec();

      if (topics.length !== topicIds.length) {
        throw new AppException(
          ApiErrorCode.NOT_FOUND,
          'One or more selected topics were not found or are inaccessible.',
          HttpStatus.NOT_FOUND,
        );
      }

      for (const topic of topics) {
        disclosedTopics.push({ id: topic._id.toString(), title: topic.title });
        appendSection(
          `Topic: ${topic.title}`,
          [
            `Title: ${topic.title}`,
            topic.description ? `Description: ${topic.description}` : '',
            topic.tags?.length ? `Tags: ${topic.tags.join(', ')}` : '',
          ]
            .filter(Boolean)
            .join('\n'),
        );
      }
    }

    // 2. Notebooks (Global scope sends metadata only; Notebook scope sends metadata unless pages selected).
    if (notebookIds.length > 0) {
      const notebookOids = notebookIds.map((id) => toObjectId(id, 'notebookId'));
      const notebooks = await this.notebookModel
        .find({ _id: { $in: notebookOids }, ownerId: ownerOid })
        .select('_id title subtitle description')
        .lean()
        .exec();

      if (notebooks.length !== notebookIds.length) {
        throw new AppException(
          ApiErrorCode.NOT_FOUND,
          'One or more selected notebooks were not found or are inaccessible.',
          HttpStatus.NOT_FOUND,
        );
      }

      for (const nb of notebooks) {
        disclosedNotebooks.push({ id: nb._id.toString(), title: nb.title });
        appendSection(
          `Notebook: ${nb.title}`,
          [nb.subtitle, nb.description].filter(Boolean).join('\n'),
        );
      }
    }

    // 3. Notebook scope: always load active notebook metadata, page index, and resolved page content + canvas objects.
    let targetPageIds = [...explicitPageIds];
    if (scope === 'notebook' && scopedNotebookId) {
      const notebookOid = toObjectId(scopedNotebookId, 'notebookId');
      const [activeNb, allNotebookPages] = await Promise.all([
        this.notebookModel
          .findOne({ _id: notebookOid, ownerId: ownerOid })
          .select('_id title subtitle description')
          .lean()
          .exec(),
        this.pageModel
          .find({ ownerId: ownerOid, notebookId: notebookOid })
          .sort({ pageNumber: 1 })
          .select('_id title pageNumber orientation backgroundType')
          .lean()
          .exec(),
      ]);

      if (activeNb && !disclosedNotebooks.some((n) => n.id === activeNb._id.toString())) {
        disclosedNotebooks.push({ id: activeNb._id.toString(), title: activeNb.title });
        appendSection(
          `Active Notebook: ${activeNb.title}`,
          [
            activeNb.subtitle ? `Subtitle: ${activeNb.subtitle}` : '',
            activeNb.description ? `Description: ${activeNb.description}` : '',
            `Total Pages: ${allNotebookPages.length}`,
            allNotebookPages.length > 0
              ? `Pages Index:\n${allNotebookPages
                  .map(
                    (p) =>
                      `- Page ${p.pageNumber}: "${p.title}" (id: ${p._id.toString()}, ${p.orientation}, ${p.backgroundType})`,
                  )
                  .join('\n')}`
              : 'Pages Index: (no pages yet)',
          ]
            .filter(Boolean)
            .join('\n'),
        );
      }

      if (targetPageIds.length === 0 && allNotebookPages.length > 0) {
        targetPageIds = resolveReferencedPageIds(
          prompt,
          allNotebookPages.map((p) => ({
            id: p._id.toString(),
            pageNumber: p.pageNumber,
            title: p.title,
          })),
          activePageId,
        );
      }
    }

    if (targetPageIds.length > 0 && scopedNotebookId) {
      const pageOids = targetPageIds.map((id) => toObjectId(id, 'pageId'));
      const notebookOid = toObjectId(scopedNotebookId, 'notebookId');
      const pages = await this.pageModel
        .find({ _id: { $in: pageOids }, ownerId: ownerOid, notebookId: notebookOid })
        .sort({ pageNumber: 1 })
        .select('_id notebookId title pageNumber document')
        .lean()
        .exec();

      if (pages.length !== targetPageIds.length) {
        throw new AppException(
          ApiErrorCode.NOT_FOUND,
          'One or more selected pages were not found in this notebook.',
          HttpStatus.NOT_FOUND,
        );
      }

      const canvasSummaryByPage = new Map<string, string[]>();
      const objects = await this.pageObjectModel
        .find({ ownerId: ownerOid, pageId: { $in: pageOids } })
        .sort({ zIndex: 1 })
        .select('pageId type alt caption shape ink widthMm heightMm xMm yMm')
        .lean()
        .exec();

      for (const obj of objects) {
        const key = obj.pageId.toString();
        const list = canvasSummaryByPage.get(key) ?? [];
        if (obj.type === 'image') {
          const label = [obj.alt?.trim(), obj.caption?.trim()].filter(Boolean).join(' — ');
          list.push(
            `Image (${Math.round(obj.widthMm)}x${Math.round(obj.heightMm)}mm${label ? `: ${label}` : ''})`,
          );
        } else if (obj.type === 'ink') {
          const pointCount = Array.isArray(obj.ink?.points) ? obj.ink.points.length : 0;
          const tool = obj.ink?.tool ?? 'pen';
          list.push(`Handwriting/Ink (${tool}, ${pointCount} point(s))`);
        } else if (obj.type === 'shape') {
          const kind = obj.shape?.kind ?? 'shape';
          list.push(`Shape (${kind}, ${Math.round(obj.widthMm)}x${Math.round(obj.heightMm)}mm)`);
        }
        canvasSummaryByPage.set(key, list);
      }

      for (const page of pages) {
        disclosedPages.push({
          id: page._id.toString(),
          notebookId: page.notebookId.toString(),
          title: page.title,
          pageNumber: page.pageNumber,
        });
        const extracted = extractSearchableFieldsFromDocument(page.document);
        const structuredOutline = extractStructuredTiptapOutline(page.document);
        const parts: string[] = [];

        if (structuredOutline) {
          parts.push(`Text & Rich Content:\n${structuredOutline}`);
        } else if (extracted.plainText) {
          parts.push(`Text Content:\n${extracted.plainText}`);
        } else {
          parts.push('Text Content: (empty)');
        }

        if (extracted.recognizedText) {
          parts.push(`Recognized Handwriting (OCR): ${extracted.recognizedText}`);
        }

        const canvasLabels = canvasSummaryByPage.get(page._id.toString()) ?? [];
        if (canvasLabels.length > 0) {
          parts.push(`Canvas & Positioned Objects: ${canvasLabels.join('; ')}`);
        }
        if (includeImages && extracted.inlineAssetKeywords) {
          parts.push(`Inline Media: ${extracted.inlineAssetKeywords}`);
        }

        appendSection(
          `Page ${page.pageNumber}: ${page.title} (id: ${page._id.toString()})`,
          parts.join('\n'),
        );
      }
    }

    const contextText = sections.join('\n\n');
    return {
      contextText,
      disclosure: {
        topics: disclosedTopics,
        notebooks: disclosedNotebooks,
        pages: disclosedPages,
        hasSelectedText,
        includeImages,
        charCount: contextText.length + (selection?.selectedText?.trim().length ?? 0),
        truncated,
      },
    };
  }
}
