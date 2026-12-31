import { Types } from 'mongoose';

import { NotificationsService } from './notifications.service';

describe('NotificationsService', () => {
  const ownerId = new Types.ObjectId().toString();
  const notifId = new Types.ObjectId().toString();

  function buildService(opts?: {
    inAppEnabled?: boolean;
    accountSecurityEnabled?: boolean;
    productivityRemindersEnabled?: boolean;
    createImpl?: jest.Mock;
    findOneAndUpdateImpl?: jest.Mock;
    findOneAndDeleteImpl?: jest.Mock;
  }) {
    const createMock =
      opts?.createImpl ??
      jest.fn().mockResolvedValue({
        _id: new Types.ObjectId(notifId),
        category: 'workspace',
        type: 'topic_created',
        title: 'Topic created',
        message: 'Created Physics',
        href: '/topics/123',
        isRead: false,
        readAt: null,
        createdAt: new Date('2026-12-31T00:00:00.000Z'),
      });

    const listDocs = [
      {
        _id: new Types.ObjectId(notifId),
        category: 'workspace',
        type: 'topic_created',
        title: 'Topic created',
        message: 'Created Physics',
        href: '/topics/123',
        isRead: false,
        readAt: null,
        createdAt: new Date('2026-12-31T00:00:00.000Z'),
      },
    ];

    const model = {
      create: createMock,
      find: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        exec: jest.fn().mockResolvedValue(listDocs),
      }),
      countDocuments: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(1) }),
      findOneAndUpdate:
        opts?.findOneAndUpdateImpl ??
        jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue({ ...listDocs[0], isRead: true, readAt: new Date() }),
        }),
      updateMany: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue({ modifiedCount: 2 }),
      }),
      findOneAndDelete:
        opts?.findOneAndDeleteImpl ??
        jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(listDocs[0]) }),
    };

    const usersService = {
      getPreferences: jest.fn().mockResolvedValue({
        notifications: {
          inAppEnabled: opts?.inAppEnabled ?? true,
          accountSecurityEnabled: opts?.accountSecurityEnabled ?? true,
          productivityRemindersEnabled: opts?.productivityRemindersEnabled ?? true,
          studyRemindersEnabled: true,
        },
      }),
    };

    return {
      service: new NotificationsService(model as never, usersService as never),
      model,
      createMock,
    };
  }

  it('creates notifications when enabled by user preferences and suppresses duplicates idempotently', async () => {
    const { service, createMock } = buildService();
    const created = await service.createForUser({
      ownerId,
      category: 'workspace',
      type: 'topic_created',
      title: 'Topic created',
      message: 'Created Physics',
      dedupeKey: 'topic_created:1',
    });
    expect(created?.id).toBe(notifId);
    expect(createMock).toHaveBeenCalledTimes(1);

    const dup = buildService({
      createImpl: jest.fn().mockRejectedValue({ code: 11000 }),
    });
    const skipped = await dup.service.createForUser({
      ownerId,
      category: 'workspace',
      type: 'topic_created',
      title: 'Topic created',
      message: 'Created Physics',
      dedupeKey: 'topic_created:1',
    });
    expect(skipped).toBeNull();
  });

  it('respects user notification preferences (inAppEnabled and category toggles)', async () => {
    const offGlobal = buildService({ inAppEnabled: false });
    expect(
      await offGlobal.service.createForUser({
        ownerId,
        category: 'workspace',
        type: 'topic_created',
        title: 'T',
        message: 'M',
      }),
    ).toBeNull();
    expect(offGlobal.createMock).not.toHaveBeenCalled();

    const offSecurity = buildService({ accountSecurityEnabled: false });
    expect(
      await offSecurity.service.createForUser({
        ownerId,
        category: 'account_security',
        type: 'password_changed',
        title: 'Password changed',
        message: 'M',
      }),
    ).toBeNull();
    expect(offSecurity.createMock).not.toHaveBeenCalled();
  });

  it('supports paginated list, unread count, markRead, markAllRead, remove, and 404 ownership checks', async () => {
    const { service } = buildService();
    const list = await service.list(ownerId, { page: 1, limit: 10, unreadOnly: true });
    expect(list.items).toHaveLength(1);
    expect(list.unreadCount).toBe(1);

    const read = await service.markRead(ownerId, notifId);
    expect(read.isRead).toBe(true);

    const all = await service.markAllRead(ownerId);
    expect(all.updatedCount).toBe(2);
    expect(all.unreadCount).toBe(0);

    const deleted = await service.remove(ownerId, notifId);
    expect(deleted.deletedId).toBe(notifId);

    const missing = buildService({
      findOneAndUpdateImpl: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(null) }),
      findOneAndDeleteImpl: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(null) }),
    });
    await expect(missing.service.markRead(ownerId, notifId)).rejects.toThrow(/not found/i);
    await expect(missing.service.remove(ownerId, notifId)).rejects.toThrow(/not found/i);
  });
});
