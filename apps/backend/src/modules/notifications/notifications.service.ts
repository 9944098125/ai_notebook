import { HttpStatus, Inject, Injectable, Logger, forwardRef } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { type Model, Types } from 'mongoose';

import { ApiErrorCode, AppException } from '../../common/exceptions/error-codes';
import { UsersService } from '../users/users.service';
import type {
  ListNotificationsQueryDto,
  NotificationDto,
  PaginatedNotificationsResponseDto,
} from './dto/notifications.dto';
import {
  Notification,
  type NotificationCategory,
  type NotificationDocument,
} from './schemas/notification.schema';

export interface CreateNotificationInput {
  ownerId: string;
  category: NotificationCategory;
  type: string;
  title: string;
  message: string;
  href?: string | null;
  dedupeKey?: string | null;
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

function toNotificationDto(doc: NotificationDocument): NotificationDto {
  return {
    id: doc._id.toString(),
    category: doc.category,
    type: doc.type,
    title: doc.title,
    message: doc.message,
    href: doc.href ?? null,
    isRead: Boolean(doc.isRead),
    readAt: doc.readAt ? doc.readAt.toISOString() : null,
    createdAt: doc.createdAt.toISOString(),
  };
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectModel(Notification.name)
    private readonly notificationModel: Model<Notification>,
    @Inject(forwardRef(() => UsersService))
    private readonly usersService: UsersService,
  ) {}

  private async isAllowedByPreferences(
    ownerId: string,
    category: NotificationCategory,
  ): Promise<boolean> {
    try {
      const prefs = await this.usersService.getPreferences(ownerId);
      const n = prefs.notifications;
      if (!n || n.inAppEnabled === false) return false;
      if (category === 'account_security' && n.accountSecurityEnabled === false) return false;
      if (category === 'study' && n.studyRemindersEnabled === false) return false;
      if (category === 'workspace' && n.productivityRemindersEnabled === false) return false;
      return true;
    } catch {
      return true;
    }
  }

  /**
   * Creates a persistent in-app notification if permitted by the user's notification
   * preferences. Duplicate `dedupeKey` inserts are treated as idempotent no-ops.
   */
  async createForUser(input: CreateNotificationInput): Promise<NotificationDto | null> {
    const allowed = await this.isAllowedByPreferences(input.ownerId, input.category);
    if (!allowed) {
      return null;
    }

    const ownerOid = toObjectId(input.ownerId, 'ownerId');
    try {
      const created = await this.notificationModel.create({
        ownerId: ownerOid,
        category: input.category,
        type: input.type.trim().slice(0, 80),
        title: input.title.trim().slice(0, 140),
        message: input.message.trim().slice(0, 400),
        href: input.href ? input.href.trim().slice(0, 240) : null,
        dedupeKey: input.dedupeKey ? input.dedupeKey.trim().slice(0, 160) : null,
        isRead: false,
        readAt: null,
      });
      return toNotificationDto(created);
    } catch (error: unknown) {
      const err = error as { code?: number };
      if (err?.code === 11000) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Best-effort wrapper so notification failures never break primary business operations.
   */
  async createSafe(input: CreateNotificationInput): Promise<void> {
    try {
      await this.createForUser(input);
    } catch (error: unknown) {
      this.logger.warn(
        `Notification write skipped (${error instanceof Error ? error.name : 'UnknownError'})`,
      );
    }
  }

  async list(
    ownerId: string,
    query: ListNotificationsQueryDto,
  ): Promise<PaginatedNotificationsResponseDto> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(50, Math.max(1, query.limit ?? 20));
    const filter: Record<string, unknown> = { ownerId: ownerOid };
    if (query.unreadOnly) {
      filter.isRead = false;
    }
    if (query.category) {
      filter.category = query.category;
    }

    const [docs, total, unreadCount] = await Promise.all([
      this.notificationModel
        .find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .exec(),
      this.notificationModel.countDocuments(filter).exec(),
      this.notificationModel.countDocuments({ ownerId: ownerOid, isRead: false }).exec(),
    ]);

    return {
      items: docs.map(toNotificationDto),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      unreadCount,
    };
  }

  async getUnreadCount(ownerId: string): Promise<{ unreadCount: number }> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const unreadCount = await this.notificationModel
      .countDocuments({ ownerId: ownerOid, isRead: false })
      .exec();
    return { unreadCount };
  }

  async markRead(ownerId: string, notificationId: string): Promise<NotificationDto> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const notifOid = toObjectId(notificationId, 'notificationId');

    const updated = await this.notificationModel
      .findOneAndUpdate(
        { _id: notifOid, ownerId: ownerOid },
        { $set: { isRead: true, readAt: new Date() } },
        { new: true },
      )
      .exec();

    if (!updated) {
      throw new AppException(
        ApiErrorCode.NOT_FOUND,
        'Notification not found.',
        HttpStatus.NOT_FOUND,
      );
    }

    return toNotificationDto(updated);
  }

  async markAllRead(ownerId: string): Promise<{ updatedCount: number; unreadCount: number }> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const result = await this.notificationModel
      .updateMany(
        { ownerId: ownerOid, isRead: false },
        { $set: { isRead: true, readAt: new Date() } },
      )
      .exec();
    return {
      updatedCount: result.modifiedCount ?? 0,
      unreadCount: 0,
    };
  }

  async remove(ownerId: string, notificationId: string): Promise<{ deletedId: string }> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const notifOid = toObjectId(notificationId, 'notificationId');

    const deleted = await this.notificationModel
      .findOneAndDelete({ _id: notifOid, ownerId: ownerOid })
      .exec();

    if (!deleted) {
      throw new AppException(
        ApiErrorCode.NOT_FOUND,
        'Notification not found.',
        HttpStatus.NOT_FOUND,
      );
    }

    return { deletedId: notificationId };
  }
}
