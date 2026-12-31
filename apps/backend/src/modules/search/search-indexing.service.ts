import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { type Model, Types } from 'mongoose';

import { Asset } from '../assets/schemas/asset.schema';
import { Notebook } from '../notebooks/schemas/notebook.schema';
import { PageObject } from '../page-objects/schemas/page-object.schema';
import { NotebookPage } from '../pages/schemas/notebook-page.schema';
import { Topic } from '../topics/schemas/topic.schema';
import { SearchProjection } from './schemas/search-projection.schema';
import { extractSearchableFieldsFromDocument } from './utils/search-text.util';

function extractBasename(value: string | null | undefined): string {
  if (!value) return '';
  const trimmed = value.trim();
  if (!trimmed || trimmed.startsWith('data:')) return '';
  const clean = trimmed.split('?')[0]?.split('#')[0] ?? '';
  const seg = clean.split('/').filter(Boolean).pop() ?? '';
  return seg.slice(0, 120);
}

@Injectable()
export class SearchIndexingService {
  private readonly logger = new Logger(SearchIndexingService.name);

  constructor(
    @InjectModel(SearchProjection.name)
    private readonly projectionModel: Model<SearchProjection>,
    @InjectModel(Topic.name)
    private readonly topicModel: Model<Topic>,
    @InjectModel(Notebook.name)
    private readonly notebookModel: Model<Notebook>,
    @InjectModel(NotebookPage.name)
    private readonly pageModel: Model<NotebookPage>,
    @InjectModel(PageObject.name)
    private readonly pageObjectModel: Model<PageObject>,
    @InjectModel(Asset.name)
    private readonly assetModel: Model<Asset>,
  ) {}

  async syncTopic(topicId: string): Promise<void> {
    if (!Types.ObjectId.isValid(topicId)) return;
    try {
      const topic = await this.topicModel.findById(topicId).lean().exec();
      if (!topic) return;

      await this.projectionModel
        .updateOne(
          { ownerId: topic.ownerId, entityType: 'topic', entityId: topic._id },
          {
            $set: {
              topicId: topic._id,
              notebookId: null,
              pageId: null,
              pageNumber: null,
              topicTitle: topic.title,
              notebookTitle: '',
              pageTitle: '',
              searchTitle: topic.title.trim().toLowerCase(),
              plainText: topic.description ?? '',
              tableText: '',
              listText: '',
              recognizedText: '',
              assetKeywords: '',
              tags: topic.tags ?? [],
              pageTemplate: null,
              isArchived: Boolean(topic.isArchived),
              entityCreatedAt: topic.createdAt,
              entityUpdatedAt: topic.updatedAt,
            },
          },
          { upsert: true },
        )
        .exec();
    } catch (error) {
      this.logger.warn(
        `Search projection syncTopic failed (topicId=${topicId}): ${error instanceof Error ? error.message : 'unknown error'}`,
      );
    }
  }

  async syncNotebook(notebookId: string): Promise<void> {
    if (!Types.ObjectId.isValid(notebookId)) return;
    try {
      const notebook = await this.notebookModel.findById(notebookId).lean().exec();
      if (!notebook) return;

      const topic = notebook.topicId
        ? await this.topicModel
            .findOne({ _id: notebook.topicId, ownerId: notebook.ownerId })
            .select('_id title tags isArchived')
            .lean()
            .exec()
        : null;

      const plainText = [notebook.subtitle ?? '', notebook.description ?? '']
        .map((s) => s.trim())
        .filter(Boolean)
        .join(' ');

      await this.projectionModel
        .updateOne(
          { ownerId: notebook.ownerId, entityType: 'notebook', entityId: notebook._id },
          {
            $set: {
              topicId: topic ? topic._id : null,
              notebookId: notebook._id,
              pageId: null,
              pageNumber: null,
              topicTitle: topic?.title ?? '',
              notebookTitle: notebook.title,
              pageTitle: '',
              searchTitle: notebook.title.trim().toLowerCase(),
              plainText,
              tableText: '',
              listText: '',
              recognizedText: '',
              assetKeywords: '',
              tags: topic?.tags ?? [],
              pageTemplate: null,
              isArchived: Boolean(topic?.isArchived),
              entityCreatedAt: notebook.createdAt,
              entityUpdatedAt: notebook.updatedAt,
            },
          },
          { upsert: true },
        )
        .exec();
    } catch (error) {
      this.logger.warn(
        `Search projection syncNotebook failed (notebookId=${notebookId}): ${error instanceof Error ? error.message : 'unknown error'}`,
      );
    }
  }

  async syncPage(pageId: string): Promise<void> {
    if (!Types.ObjectId.isValid(pageId)) return;
    try {
      const page = await this.pageModel.findById(pageId).lean().exec();
      if (!page) return;

      const notebook = await this.notebookModel
        .findOne({ _id: page.notebookId, ownerId: page.ownerId })
        .select('_id title topicId')
        .lean()
        .exec();

      const topic =
        notebook && notebook.topicId
          ? await this.topicModel
              .findOne({ _id: notebook.topicId, ownerId: page.ownerId })
              .select('_id title tags isArchived')
              .lean()
              .exec()
          : null;

      const pageObjects = await this.pageObjectModel
        .find({ ownerId: page.ownerId, pageId: page._id, type: 'image' })
        .select('assetId src alt caption')
        .lean()
        .exec();

      const assetIds = pageObjects
        .map((obj) => obj.assetId)
        .filter((id): id is Types.ObjectId => Boolean(id));

      const assets =
        assetIds.length > 0
          ? await this.assetModel
              .find({ _id: { $in: assetIds }, ownerId: page.ownerId })
              .select('_id publicId format mimeType')
              .lean()
              .exec()
          : [];
      const assetMap = new Map(assets.map((a) => [a._id.toString(), a]));

      const objectKeywords: string[] = [];
      for (const obj of pageObjects) {
        if (obj.alt?.trim()) objectKeywords.push(obj.alt.trim());
        if (obj.caption?.trim()) objectKeywords.push(obj.caption.trim());
        const srcName = extractBasename(obj.src);
        if (srcName) objectKeywords.push(srcName);
        if (obj.assetId) {
          const asset = assetMap.get(obj.assetId.toString());
          if (asset) {
            const publicName = extractBasename(asset.publicId);
            if (publicName) objectKeywords.push(publicName);
            if (asset.format) objectKeywords.push(asset.format);
            if (asset.mimeType) objectKeywords.push(asset.mimeType);
          }
        }
      }

      const extracted = extractSearchableFieldsFromDocument(page.document);
      const combinedAssetKeywords = [extracted.inlineAssetKeywords, ...objectKeywords]
        .filter(Boolean)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();

      await this.projectionModel
        .updateOne(
          { ownerId: page.ownerId, entityType: 'page', entityId: page._id },
          {
            $set: {
              topicId: topic ? topic._id : null,
              notebookId: page.notebookId,
              pageId: page._id,
              pageNumber: page.pageNumber,
              topicTitle: topic?.title ?? '',
              notebookTitle: notebook?.title ?? '',
              pageTitle: page.title,
              searchTitle: page.title.trim().toLowerCase(),
              plainText: extracted.plainText,
              tableText: extracted.tableText,
              listText: extracted.listText,
              recognizedText: extracted.recognizedText,
              assetKeywords: combinedAssetKeywords,
              tags: topic?.tags ?? [],
              pageTemplate: page.templateId,
              isArchived: Boolean(topic?.isArchived),
              entityCreatedAt: page.createdAt,
              entityUpdatedAt: page.updatedAt,
            },
          },
          { upsert: true },
        )
        .exec();
    } catch (error) {
      this.logger.warn(
        `Search projection syncPage failed (pageId=${pageId}): ${error instanceof Error ? error.message : 'unknown error'}`,
      );
    }
  }

  async syncPagesForNotebook(notebookId: string): Promise<void> {
    if (!Types.ObjectId.isValid(notebookId)) return;
    try {
      const pages = await this.pageModel
        .find({ notebookId: new Types.ObjectId(notebookId) })
        .select('_id')
        .lean()
        .exec();
      for (const page of pages) {
        await this.syncPage(page._id.toString());
      }
    } catch (error) {
      this.logger.warn(
        `Search projection syncPagesForNotebook failed (notebookId=${notebookId}): ${error instanceof Error ? error.message : 'unknown error'}`,
      );
    }
  }

  async syncNotebooksAndPagesForTopic(topicId: string): Promise<void> {
    if (!Types.ObjectId.isValid(topicId)) return;
    try {
      await this.syncTopic(topicId);
      const notebooks = await this.notebookModel
        .find({ topicId: new Types.ObjectId(topicId) })
        .select('_id')
        .lean()
        .exec();
      for (const nb of notebooks) {
        const nbId = nb._id.toString();
        await this.syncNotebook(nbId);
        await this.syncPagesForNotebook(nbId);
      }
    } catch (error) {
      this.logger.warn(
        `Search projection syncNotebooksAndPagesForTopic failed (topicId=${topicId}): ${error instanceof Error ? error.message : 'unknown error'}`,
      );
    }
  }

  async deleteTopicProjection(ownerId: string, topicId: string): Promise<void> {
    if (!Types.ObjectId.isValid(ownerId) || !Types.ObjectId.isValid(topicId)) return;
    try {
      await this.projectionModel
        .deleteMany({
          ownerId: new Types.ObjectId(ownerId),
          $or: [
            { entityType: 'topic', entityId: new Types.ObjectId(topicId) },
            { topicId: new Types.ObjectId(topicId) },
          ],
        })
        .exec();
    } catch (error) {
      this.logger.warn(
        `Search projection deleteTopicProjection failed (topicId=${topicId}): ${error instanceof Error ? error.message : 'unknown error'}`,
      );
    }
  }

  async deleteNotebookProjection(ownerId: string, notebookId: string): Promise<void> {
    if (!Types.ObjectId.isValid(ownerId) || !Types.ObjectId.isValid(notebookId)) return;
    try {
      await this.projectionModel
        .deleteMany({
          ownerId: new Types.ObjectId(ownerId),
          $or: [
            { entityType: 'notebook', entityId: new Types.ObjectId(notebookId) },
            { notebookId: new Types.ObjectId(notebookId) },
          ],
        })
        .exec();
    } catch (error) {
      this.logger.warn(
        `Search projection deleteNotebookProjection failed (notebookId=${notebookId}): ${error instanceof Error ? error.message : 'unknown error'}`,
      );
    }
  }

  async deletePageProjection(ownerId: string, pageId: string): Promise<void> {
    if (!Types.ObjectId.isValid(ownerId) || !Types.ObjectId.isValid(pageId)) return;
    try {
      await this.projectionModel
        .deleteOne({
          ownerId: new Types.ObjectId(ownerId),
          entityType: 'page',
          entityId: new Types.ObjectId(pageId),
        })
        .exec();
    } catch (error) {
      this.logger.warn(
        `Search projection deletePageProjection failed (pageId=${pageId}): ${error instanceof Error ? error.message : 'unknown error'}`,
      );
    }
  }

  /**
   * Rebuilds search projections for an owner when needed (e.g., first search on pre-existing data).
   */
  async reconcileOwnerProjections(ownerId: string): Promise<{
    topics: number;
    notebooks: number;
    pages: number;
  }> {
    if (!Types.ObjectId.isValid(ownerId)) {
      return { topics: 0, notebooks: 0, pages: 0 };
    }
    const ownerOid = new Types.ObjectId(ownerId);
    const [topics, notebooks, pages] = await Promise.all([
      this.topicModel.find({ ownerId: ownerOid }).select('_id').lean().exec(),
      this.notebookModel.find({ ownerId: ownerOid }).select('_id').lean().exec(),
      this.pageModel.find({ ownerId: ownerOid }).select('_id').lean().exec(),
    ]);

    for (const t of topics) {
      await this.syncTopic(t._id.toString());
    }
    for (const n of notebooks) {
      await this.syncNotebook(n._id.toString());
    }
    for (const p of pages) {
      await this.syncPage(p._id.toString());
    }

    return {
      topics: topics.length,
      notebooks: notebooks.length,
      pages: pages.length,
    };
  }

  async ensureOwnerHasProjections(ownerId: string): Promise<void> {
    if (!Types.ObjectId.isValid(ownerId)) return;
    try {
      const ownerOid = new Types.ObjectId(ownerId);
      const existingCount = await this.projectionModel.countDocuments({ ownerId: ownerOid }).exec();
      if (existingCount > 0) return;

      const [hasTopics, hasNotebooks, hasPages] = await Promise.all([
        this.topicModel.exists({ ownerId: ownerOid }).exec(),
        this.notebookModel.exists({ ownerId: ownerOid }).exec(),
        this.pageModel.exists({ ownerId: ownerOid }).exec(),
      ]);
      if (hasTopics || hasNotebooks || hasPages) {
        await this.reconcileOwnerProjections(ownerId);
      }
    } catch (error) {
      this.logger.warn(
        `Search projection lazy reconciliation failed: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
    }
  }
}
