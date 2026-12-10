/**
 * `isLastSaveOnDisk` (E3): the one read-only check behind "Your last save is
 * safe." on both the crash screen and the post-boot fatal toast.
 */
const mockReadSaveSlot = jest.fn<Promise<string | null>, [number]>();
jest.mock('@/utils/saveValidation', () => ({
  readSaveSlot: (slot: number) => mockReadSaveSlot(slot),
}));

import { isLastSaveOnDisk } from '@/utils/lastSaveOnDisk';

function fakeStorage(values: Record<string, string>) {
  return {
    getItem: jest.fn(async (key: string) => values[key] ?? null),
    removeItem: jest.fn(),
    multiRemove: jest.fn(),
  };
}

describe('isLastSaveOnDisk', () => {
  beforeEach(() => mockReadSaveSlot.mockReset());

  it('is true when the last slot holds a save that verifies', async () => {
    mockReadSaveSlot.mockResolvedValue('{"v":1}');
    const storage = fakeStorage({ lastSlot: '2' });
    await expect(isLastSaveOnDisk(storage)).resolves.toBe(true);
    expect(mockReadSaveSlot).toHaveBeenCalledWith(2);
  });

  it('is false when there is no last slot', async () => {
    await expect(isLastSaveOnDisk(fakeStorage({}))).resolves.toBe(false);
    expect(mockReadSaveSlot).not.toHaveBeenCalled();
  });

  it('is false when the slot has no verifying save', async () => {
    mockReadSaveSlot.mockResolvedValue(null);
    await expect(isLastSaveOnDisk(fakeStorage({ lastSlot: '1' }))).resolves.toBe(false);
  });

  it('is false, not a throw, when storage fails', async () => {
    mockReadSaveSlot.mockRejectedValue(new Error('disk gone'));
    await expect(isLastSaveOnDisk(fakeStorage({ lastSlot: '1' }))).resolves.toBe(false);
  });

  it('is read-only: it deletes nothing', async () => {
    mockReadSaveSlot.mockResolvedValue('{"v":1}');
    const storage = fakeStorage({ lastSlot: '1', error_backup_1: 'x' });
    await isLastSaveOnDisk(storage);
    expect(storage.removeItem).not.toHaveBeenCalled();
    expect(storage.multiRemove).not.toHaveBeenCalled();
  });
});
