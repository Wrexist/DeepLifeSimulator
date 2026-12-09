/**
 * MON-2 / jury D2: real-money banking unlocks are account-level.
 *
 * Prestige, heir and rewind carry every purchased `settings` flag from the
 * outgoing life (accountEntitlements.ts), but a New Game in ANOTHER slot has no
 * outgoing life: it was built from `initialGameState`, so Private Banking,
 * Financial Planning, Business Banking and the Premium Credit Card came back
 * undefined while the store copy says "Applies to all your cards, forever".
 *
 * The non-consumable grant now also writes a signed account envelope, and
 * `buildNewGameState` applies it. Only NON-consumable grants are recorded:
 * the unlocks inside a consumable pack get a restorable successor SKU (D1).
 */
import { IAPService } from '@/services/IAPService';
import { IAP_PRODUCTS, getProductConfig } from '@/utils/iapConfig';
import { buildNewGameState, type BuildGameStateParams } from '@/src/features/onboarding/gameStateBuilder';
import { initialGameState, STATE_VERSION } from '@/contexts/game/initialState';
import {
  ACCOUNT_UNLOCK_SETTINGS_KEYS,
  PURCHASED_SETTINGS_KEYS,
  applyAccountUnlocksToNewLife,
  sanitizeAccountUnlocks,
} from '@/lib/prestige/accountEntitlements';

const mockStorage = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: {
  getItem: jest.fn(async (key: string) => mockStorage.get(key) ?? null),
  setItem: jest.fn(async (key: string, value: string) => { mockStorage.set(key, value); }),
  removeItem: jest.fn(async (key: string) => { mockStorage.delete(key); }),
} }));
jest.mock('@/utils/safeStorage', () => ({
  safeGetItem: jest.fn(async (key: string) => mockStorage.get(key) ?? null),
  safeSetItem: jest.fn(async (key: string, value: string) => { mockStorage.set(key, value); return true; }),
  safeRemoveItem: jest.fn(async (key: string) => { mockStorage.delete(key); return true; }),
}));

const service = new IAPService();

/** What the disk-grant path calls for a purchase or a restore of `productId`. */
async function grant(productId: string): Promise<boolean> {
  const config = getProductConfig(productId);
  if (!config) throw new Error(`no config for ${productId}`);
  return service.persistPermanentPerks(config, productId);
}

function newSlotState(accountUnlocks?: readonly string[]) {
  const params: BuildGameStateParams = {
    initialGameState,
    stateVersion: STATE_VERSION,
    firstName: 'Ada',
    lastName: 'Slot',
    sex: 'female',
    sexuality: 'straight',
    scenario: { id: 'dropout', start: { age: 18, cash: 500 } },
    challengeScenarioId: undefined,
    selectedPerks: [],
    permanentPerks: [],
    accountUnlocks,
    selectedMindset: null,
  };
  return buildNewGameState(params);
}

beforeEach(() => {
  mockStorage.clear();
});

describe('banking unlocks bought in one slot apply to a New Game in another (MON-2)', () => {
  it('Private Banking bought in slot 1 is on in a new life in slot 2', async () => {
    expect(await grant(IAP_PRODUCTS.PRIVATE_BANKING)).toBe(true);

    const unlocks = await IAPService.loadAccountUnlocks();
    expect(unlocks).toEqual(['privateBanking']);

    const slot2 = newSlotState(unlocks);
    expect(slot2.settings.privateBanking).toBe(true);
  });

  it('all four banking SKUs are recorded, and the record is a union', async () => {
    await grant(IAP_PRODUCTS.FINANCIAL_PLANNING);
    await grant(IAP_PRODUCTS.PRIVATE_BANKING);
    await grant(IAP_PRODUCTS.BUSINESS_BANKING);
    await grant(IAP_PRODUCTS.PREMIUM_CREDIT_CARD);
    // Re-granting one (a Restore tap) never drops the others.
    await grant(IAP_PRODUCTS.FINANCIAL_PLANNING);

    const unlocks = await IAPService.loadAccountUnlocks();
    expect([...unlocks].sort()).toEqual([...ACCOUNT_UNLOCK_SETTINGS_KEYS].sort());

    const slot2 = newSlotState(unlocks);
    for (const key of ACCOUNT_UNLOCK_SETTINGS_KEYS) {
      expect(`${key}: ${String(slot2.settings[key])}`).toBe(`${key}: true`);
    }
  });

  it('a CONSUMABLE pack does not write account unlocks (that half is D1)', async () => {
    // The Mega Pack's config implies all four banking flags, but it is a
    // consumable; its permanent half gets a restorable successor instead.
    expect(await grant(IAP_PRODUCTS.GEMS_MEGA)).toBe(true);
    expect(await IAPService.loadAccountUnlocks()).toEqual([]);
  });

  it('the Everything Unlocked successor (a non-consumable) does write them', async () => {
    await grant(IAP_PRODUCTS.EVERYTHING_UNLOCK);
    expect([...(await IAPService.loadAccountUnlocks())].sort()).toEqual([...ACCOUNT_UNLOCK_SETTINGS_KEYS].sort());
  });

  it('a product with no banking flag leaves the envelope untouched', async () => {
    await grant(IAP_PRODUCTS.REMOVE_ADS);
    expect(mockStorage.has('account_unlocks_v1')).toBe(false);
  });

  it('a tampered envelope fails closed', async () => {
    await grant(IAP_PRODUCTS.PRIVATE_BANKING);
    const raw = mockStorage.get('account_unlocks_v1')!;
    // Swap in a DIFFERENT valid key, so only the signature check can refuse it.
    expect(raw).toContain('privateBanking');
    mockStorage.set('account_unlocks_v1', raw.replace('privateBanking', 'businessBanking'));
    expect(await IAPService.loadAccountUnlocks()).toEqual([]);
  });

  it('a failed storage write is reported, so the grant fails closed', async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const safeStorage = require('@/utils/safeStorage') as { safeSetItem: jest.Mock };
    safeStorage.safeSetItem.mockImplementation(async (key: string, value: string) => {
      if (key === 'account_unlocks_v1') return false;
      mockStorage.set(key, value);
      return true;
    });
    try {
      expect(await grant(IAP_PRODUCTS.PRIVATE_BANKING)).toBe(false);
    } finally {
      safeStorage.safeSetItem.mockImplementation(async (key: string, value: string) => {
        mockStorage.set(key, value);
        return true;
      });
    }
  });
});

describe('buildNewGameState applies account unlocks safely', () => {
  it('no unlocks: the new life starts without them (unchanged behaviour)', () => {
    expect(newSlotState().settings.privateBanking).toBeFalsy();
    expect(newSlotState([]).settings.privateBanking).toBeFalsy();
  });

  it('never writes through to the initialGameState template', () => {
    newSlotState(['privateBanking']);
    expect((initialGameState.settings as unknown as Record<string, unknown>).privateBanking).toBeFalsy();
    expect(newSlotState().settings.privateBanking).toBeFalsy();
  });

  it('ignores anything that is not a banking unlock', () => {
    const state = { settings: { adsRemoved: false } as Record<string, unknown> };
    applyAccountUnlocksToNewLife(state, ['adsRemoved', 'lifetimePremium', 'privateBanking', 42 as unknown as string]);
    expect(state.settings).toEqual({ adsRemoved: false, privateBanking: true });
    expect(sanitizeAccountUnlocks(['privateBanking', 'privateBanking', 'x'])).toEqual(['privateBanking']);
  });

  it('every account unlock is also carried across prestige / heir / rewind', () => {
    for (const key of ACCOUNT_UNLOCK_SETTINGS_KEYS) {
      expect(PURCHASED_SETTINGS_KEYS as readonly string[]).toContain(key);
    }
  });
});
