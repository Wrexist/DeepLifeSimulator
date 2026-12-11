/**
 * AppScaffold - the one shell for an in-phone app (audit/S3.md §1.2).
 *
 * Every app used to repeat the same stack by hand (AppHeader, a green cash
 * chip, a segmented control, a "Recipe B" hero, cards). The target stack,
 * built only from SYSTEM primitives, top to bottom:
 *
 *   topBar   the app's nav row (today's `AppHeader`: back, neutral cash chip).
 *            Fixed; it does not scroll. Optional.
 *   header   `SceneHeader` (kicker, title, subtitle, a trailing node) - the
 *            Bank frame's big "Bank" title. Scrolls with the body.
 *   stage    `AppStage` (object on its pool, or number on a quiet glow),
 *            fed this scaffold's scroll position so it collapses on scroll.
 *   body     the app's flat content (`DepthCard e1` groups, one e2), a
 *            `SegmentedControl` first when the app has tabs.
 *
 * One `Animated.ScrollView`, its `scrollY` driven by a native
 * `Animated.event`, on the `elevation.e0` canvas. A body that is itself a
 * virtualised list must not nest inside this ScrollView; such an app keeps
 * its list and renders `AppStage` as the list header (not built here: no app
 * migrates in Stage 4).
 */
import React, { useRef } from 'react';
import {
  Animated,
  StyleSheet,
  View,
  type RefreshControlProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { elevation } from '@/lib/config/theme';
import { responsiveSpacing } from '@/utils/scaling';
import SceneHeader from '@/components/ui/SceneHeader';
import AppStage, { type AppStageProps } from './AppStage';

export interface AppScaffoldProps {
  /** The app's name, in `SceneHeader` `tier1Title`. */
  title: string;
  subtitle?: string;
  kicker?: string;
  /** `SceneHeader`'s trailing node (a plain Button, a chip). */
  headerRight?: React.ReactNode;
  /** The fixed nav row above the scroll (the app's `AppHeader`). */
  topBar?: React.ReactNode;
  /** The hero band. Omit for an app with no stage. `scrollY` is supplied here. */
  stage?: Omit<AppStageProps, 'scrollY'>;
  /** The flat body. */
  children?: React.ReactNode;
  /** Pull-to-refresh, passed to the ScrollView. */
  refreshControl?: React.ReactElement<RefreshControlProps>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export default function AppScaffold({
  title,
  subtitle,
  kicker,
  headerRight,
  topBar,
  stage,
  children,
  refreshControl,
  contentContainerStyle,
  style,
  testID,
}: AppScaffoldProps) {
  const scrollY = useRef(new Animated.Value(0)).current;
  const onScroll = useRef(
    Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
      useNativeDriver: true,
    }),
  ).current;

  return (
    <View testID={testID} style={[styles.root, style]}>
      {topBar ? <View style={styles.topBar}>{topBar}</View> : null}
      <Animated.ScrollView
        testID={testID ? `${testID}-scroll` : undefined}
        onScroll={onScroll}
        scrollEventThrottle={16}
        refreshControl={refreshControl}
        contentContainerStyle={[styles.content, contentContainerStyle]}
        showsVerticalScrollIndicator={false}
      >
        <SceneHeader
          title={title}
          subtitle={subtitle}
          kicker={kicker}
          right={headerRight}
          style={styles.header}
          testID={testID ? `${testID}-header` : undefined}
        />
        {stage ? (
          <AppStage
            {...stage}
            scrollY={scrollY}
            testID={stage.testID ?? (testID ? `${testID}-stage` : undefined)}
          />
        ) : null}
        <View style={styles.body}>{children}</View>
      </Animated.ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: elevation.e0.fill },
  topBar: { paddingHorizontal: responsiveSpacing.md },
  content: { paddingBottom: responsiveSpacing['3xl'] },
  header: {
    paddingHorizontal: responsiveSpacing.md,
    paddingTop: responsiveSpacing.sm,
    paddingBottom: responsiveSpacing.md,
  },
  body: { paddingHorizontal: responsiveSpacing.md, gap: responsiveSpacing.md },
});
