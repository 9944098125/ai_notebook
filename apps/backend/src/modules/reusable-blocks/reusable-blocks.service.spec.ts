import { Types } from 'mongoose';

import { ReusableBlocksService } from './reusable-blocks.service';

describe('ReusableBlocksService', () => {
  const ownerId = new Types.ObjectId().toString();
  const otherOwnerId = new Types.ObjectId().toString();
  const blockId = new Types.ObjectId().toString();

  function createService() {
    const createdDoc = {
      _id: new Types.ObjectId(blockId),
      ownerId: new Types.ObjectId(ownerId),
      name: 'Lecture Header',
      description: 'Reusable lecture intro',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Topic:' }] }],
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    };

    const mockModel = {
      create: jest.fn().mockResolvedValue(createdDoc),
      find: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnValue({
          skip: jest.fn().mockReturnValue({
            limit: jest.fn().mockReturnValue({
              exec: jest.fn().mockResolvedValue([createdDoc]),
            }),
          }),
        }),
      }),
      countDocuments: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue(1),
      }),
      findOne: jest.fn().mockImplementation((filter: Record<string, unknown>) => ({
        exec: jest.fn().mockResolvedValue(String(filter.ownerId) === ownerId ? createdDoc : null),
      })),
      findOneAndUpdate: jest.fn().mockImplementation((filter: Record<string, unknown>) => ({
        exec: jest
          .fn()
          .mockResolvedValue(
            String(filter.ownerId) === ownerId ? { ...createdDoc, name: 'Renamed Block' } : null,
          ),
      })),
      findOneAndDelete: jest.fn().mockImplementation((filter: Record<string, unknown>) => ({
        exec: jest.fn().mockResolvedValue(String(filter.ownerId) === ownerId ? createdDoc : null),
      })),
    };

    const service = new ReusableBlocksService(mockModel as never);
    return { service, mockModel };
  }

  it('creates and validates a reusable block scoped to the owner', async () => {
    const { service, mockModel } = createService();
    const res = await service.create(ownerId, {
      name: 'Lecture Header',
      description: 'Reusable lecture intro',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Topic:' }] }],
    });

    expect(mockModel.create).toHaveBeenCalledTimes(1);
    expect(res.name).toBe('Lecture Header');
    expect(res.content).toHaveLength(1);
  });

  it('enforces owner isolation on getById, update, and remove', async () => {
    const { service } = createService();

    const own = await service.getById(ownerId, blockId);
    expect(own.id).toBe(blockId);

    await expect(service.getById(otherOwnerId, blockId)).rejects.toThrow(/not found/i);
    await expect(service.update(otherOwnerId, blockId, { name: 'Hijack' })).rejects.toThrow(
      /not found/i,
    );
    await expect(service.remove(otherOwnerId, blockId)).rejects.toThrow(/not found/i);

    const updated = await service.update(ownerId, blockId, { name: 'Renamed Block' });
    expect(updated.name).toBe('Renamed Block');

    const removed = await service.remove(ownerId, blockId);
    expect(removed.deletedId).toBe(blockId);
  });
});
