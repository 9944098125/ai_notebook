import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { type Model, Types } from 'mongoose';

import { ApiErrorCode, AppException } from '../../common/exceptions/error-codes';
import { Notebook } from '../notebooks/schemas/notebook.schema';
import { PageObject } from '../page-objects/schemas/page-object.schema';
import { NotebookPage } from '../pages/schemas/notebook-page.schema';
import { extractSearchableFieldsFromDocument } from '../search/utils/search-text.util';
import { Topic } from '../topics/schemas/topic.schema';
import { AI_MAX_CONTEXT_CHARS } from './ai.constants';
import type { AiContextDisclosureDto, AiContextSelectionDto } from './dto/ai.dto';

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
  ): Promise<AssembledAiContext> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const topicIds = Array.from(new Set(selection?.topicIds ?? []));
    const notebookIds = Array.from(new Set(selection?.notebookIds ?? []));
    const pageIds = Array.from(new Set(selection?.pageIds ?? []));
    const includeImages = Boolean(selection?.includeImages);
    const hasSelectedText = Boolean(selection?.selectedText?.trim());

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

    // 1. Explicitly selected Topics (strictly owner-verified).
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
        const meta = [
          `Title: ${topic.title}`,
          topic.description ? `Description: ${topic.description}` : '',
          topic.tags?.length ? `Tags: ${topic.tags.join(', ')}` : '',
        ]
          .filter(Boolean)
          .join('\n');
        appendSection(`Topic: ${topic.title}`, meta);
      }
    }

    // 2. Explicitly selected Notebooks (strictly owner-verified).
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
        const nbPages = await this.pageModel
          .find({ ownerId: ownerOid, notebookId: nb._id })
          .sort({ pageNumber: 1 })
          .limit(15)
          .select('_id title pageNumber document')
          .lean()
          .exec();

        const nbText = nbPages
          .map((p) => {
            const extracted = extractSearchableFieldsFromDocument(p.document);
            return `Page ${p.pageNumber} (${p.title}): ${extracted.plainText}`;
          })
          .filter(Boolean)
          .join('\n');

        appendSection(
          `Notebook: ${nb.title}`,
          [nb.subtitle, nb.description, nbText].filter(Boolean).join('\n'),
        );
      }
    }

    // 3. Explicitly selected Pages (fetches ONLY selected pages, never whole notebooks).
    if (pageIds.length > 0) {
      const pageOids = pageIds.map((id) => toObjectId(id, 'pageId'));
      const pages = await this.pageModel
        .find({ _id: { $in: pageOids }, ownerId: ownerOid })
        .sort({ pageNumber: 1 })
        .select('_id notebookId title pageNumber document')
        .lean()
        .exec();

      if (pages.length !== pageIds.length) {
        throw new AppException(
          ApiErrorCode.NOT_FOUND,
          'One or more selected pages were not found or are inaccessible.',
          HttpStatus.NOT_FOUND,
        );
      }

      const imageMetaByPage = new Map<string, string[]>();
      if (includeImages) {
        const objects = await this.pageObjectModel
          .find({ ownerId: ownerOid, pageId: { $in: pageOids }, type: 'image' })
          .select('pageId alt caption')
          .lean()
          .exec();
        for (const obj of objects) {
          const key = obj.pageId.toString();
          const list = imageMetaByPage.get(key) ?? [];
          const label = [obj.alt?.trim(), obj.caption?.trim()].filter(Boolean).join(' — ');
          if (label) list.push(label);
          imageMetaByPage.set(key, list);
        }
      }

      for (const page of pages) {
        disclosedPages.push({
          id: page._id.toString(),
          notebookId: page.notebookId.toString(),
          title: page.title,
          pageNumber: page.pageNumber,
        });
        const extracted = extractSearchableFieldsFromDocument(page.document);
        const parts = [extracted.plainText];
        if (extracted.recognizedText) {
          parts.push(`Recognized Handwriting: ${extracted.recognizedText}`);
        }
        if (includeImages) {
          const imgLabels = imageMetaByPage.get(page._id.toString()) ?? [];
          if (imgLabels.length > 0) {
            parts.push(`Image Captions/Alt: ${imgLabels.join('; ')}`);
          }
          if (extracted.inlineAssetKeywords) {
            parts.push(`Inline Media: ${extracted.inlineAssetKeywords}`);
          }
        }
        appendSection(`Page ${page.pageNumber}: ${page.title}`, parts.filter(Boolean).join('\n'));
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
