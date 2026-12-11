/**
 * Stage 6 (S2 L0) - the Life tab is three peers: Health · Market · Family.
 *
 * Family used to be a header chip that opened a full-screen Modal (and before
 * that a "fake segment" that opened the modal without becoming selected). It
 * is now a real segment that renders `FamilyTab embedded` inline, mounted
 * once, hidden and frozen like its peers.
 */
import React from 'react';
import { Modal } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import { useLocalSearchParams } from 'expo-router';
import { AppProviders } from '@/contexts/AppProviders';
import Freeze from '@/components/ui/Freeze';

const mockFamilyProps: Record<string, unknown>[] = [];
jest.mock('@/components/FamilyTab', () => {
  const FamilyProbe = (props: Record<string, unknown>) => {
    mockFamilyProps.push(props);
    return null;
  };
  return { __esModule: true, default: FamilyProbe };
});
jest.mock('@/app/(tabs)/health', () => ({ HealthScreenContent: () => null }));
jest.mock('@/app/(tabs)/market', () => ({ MarketScreenContent: () => null }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Life = require('@/app/(tabs)/life').default as React.ComponentType;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const FamilyTab = require('@/components/FamilyTab').default as React.ComponentType;

function mount() {
  let renderer!: TestRenderer.ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(
      <AppProviders>
        <Life />
      </AppProviders>,
    );
  });
  return renderer;
}

function press(renderer: TestRenderer.ReactTestRenderer, label: string) {
  const target = renderer.root.find(
    (node) => node.props.accessibilityLabel === label && typeof node.props.onPress === 'function',
  );
  act(() => target.props.onPress());
}

beforeEach(() => {
  mockFamilyProps.length = 0;
  (useLocalSearchParams as jest.Mock).mockReturnValue({});
});

describe('Life shell: Health · Market · Family', () => {
  it('offers three peer segments and no Family chip or modal', () => {
    const renderer = mount();
    try {
      for (const label of ['Health', 'Market', 'Family']) {
        expect(renderer.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function').length).toBeGreaterThan(0);
      }
      expect(renderer.root.findAllByType(Modal)).toHaveLength(0);
      expect(renderer.root.findAll((n) => n.props.accessibilityHint === 'Opens your family - partner, children and heir')).toHaveLength(0);
      // Family is mounted only on first visit.
      expect(renderer.root.findAllByType(FamilyTab)).toHaveLength(0);
    } finally {
      act(() => renderer.unmount());
    }
  });

  it('selecting Family renders FamilyTab embedded inline, then freezes and hides it like its peers', () => {
    const renderer = mount();
    try {
      press(renderer, 'Family');
      const family = renderer.root.findByType(FamilyTab);
      expect(family.props.embedded).toBe(true);
      expect(family.props.onClose).toBeUndefined();
      expect(renderer.root.findAllByType(Modal)).toHaveLength(0);

      const freezeOf = () => renderer.root.findAllByType(Freeze).find((f) => f.findAllByType(FamilyTab).length > 0)!;
      expect(freezeOf().props.freeze).toBe(false);

      press(renderer, 'Health');
      // Still mounted (keeps its scroll), but frozen and hidden from screen readers.
      expect(renderer.root.findAllByType(FamilyTab)).toHaveLength(1);
      expect(freezeOf().props.freeze).toBe(true);
      const host = freezeOf().parent!;
      expect(host.props.accessibilityElementsHidden).toBe(true);
      expect(host.props.importantForAccessibility).toBe('no-hide-descendants');
      expect(host.props.pointerEvents).toBe('none');
    } finally {
      act(() => renderer.unmount());
    }
  });

  it('a deep link with segment=family lands on Family', () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ segment: 'family', ts: '1' });
    const renderer = mount();
    try {
      expect(renderer.root.findByType(FamilyTab).props.embedded).toBe(true);
    } finally {
      act(() => renderer.unmount());
    }
  });
});
