/**
 * Render tests run FlatList rows (swarm pass 2, STAB-9).
 *
 * The jest react-native mock rendered `FlatList` / `SectionList` as inert host
 * tags, so `renderItem` was never called in any render or smoke test. A row
 * component that threw (Pulse's PostCard, Contacts, Spark chat, Journal, ...)
 * passed every suite. `jest.setup.js` now renders the header, the empty
 * component and the first `initialNumToRender ?? 10` rows.
 */
import React from 'react';
import { Text } from 'react-native';
import type { ReactTestInstance } from 'react-test-renderer';
import { renderWithProviders } from './helpers/renderWithProviders';
import FeedScreen from '@/components/mobile/Pulse/screens/FeedScreen';

let rowShouldThrow = false;
jest.mock('@/components/mobile/Pulse/components/PostCard', () => {
  const ReactActual = jest.requireActual('react');
  const { Text: MockText } = jest.requireMock('react-native');
  return {
    __esModule: true,
    default: (props: { post: { id: string } }) => {
      if (rowShouldThrow) throw new Error('PostCard row exploded');
      return ReactActual.createElement(MockText, { testID: 'post-card' }, `PostCard:${props.post.id}`);
    },
  };
});

const noop = () => {};

function renderFeed() {
  return renderWithProviders(
    <FeedScreen onCompose={noop} onOpenPostDetail={noop} onGoLive={noop} onBoostPost={noop} onTapNpc={noop} />,
  );
}

function postCards(root: ReactTestInstance): ReactTestInstance[] {
  return root.findAll((n) => n.props.testID === 'post-card' && n.type === Text);
}

describe('FlatList rows render under the jest RN mock (STAB-9)', () => {
  afterEach(() => {
    rowShouldThrow = false;
  });

  it('FeedScreen renders a PostCard for each of the first rows', () => {
    expect.hasAssertions();
    const r = renderFeed();
    const list = r.renderer.root.find((n) => String(n.type) === 'FlatList');
    const data = list.props.data as unknown[];
    expect(data.length).toBeGreaterThan(0);
    expect(postCards(r.renderer.root)).toHaveLength(Math.min(10, data.length));
    r.unmount();
  });

  it('a row component that throws now fails the render instead of passing unseen', () => {
    expect.hasAssertions();
    rowShouldThrow = true;
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(() => renderFeed()).toThrow(/crashed/);
    } finally {
      consoleError.mockRestore();
    }
  });
});
