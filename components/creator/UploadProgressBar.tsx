/**
 * UploadProgressBar - the YouVideo upload moment (S3 §B5, Stage 7 wave D).
 *
 * A thin bar runs along the bottom edge of the draft thumbnail over
 * `duration.celebrate`, then calls `onDone`, which hands over to the existing
 * success flow (the recap sheet). It is a PRESENTATION beat after the upload
 * has already been committed: the action ran, the save was queued, and this
 * only decides when the recap appears.
 *
 * State-driven: the caller mounts it while an upload is "running" and unmounts
 * it in `onDone`. Native driver (a `scaleX` from the left edge). Reduce Motion:
 * no bar, `onDone` fires at once.
 */
import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { duration, easing } from '@/lib/config/motion';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { colors } from '@/lib/config/theme';
import { scale } from '@/utils/scaling';

export const UPLOAD_PROGRESS_MS = duration.celebrate;

interface Props {
  /** The bar's fill: the brand colour (the upload IS the app's one primary). */
  color: string;
  onDone: () => void;
  testID?: string;
}

export default function UploadProgressBar({ color, onDone, testID = 'upload-progress' }: Props) {
  const reduced = useReducedMotion();
  const progress = useRef(new Animated.Value(0)).current;
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  }, [onDone]);

  useEffect(() => {
    if (reduced) {
      done.current();
      return undefined;
    }
    let cancelled = false;
    progress.setValue(0);
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: UPLOAD_PROGRESS_MS,
      easing: easing.standard,
      useNativeDriver: true,
    });
    anim.start(({ finished }) => {
      if (finished && !cancelled) done.current();
    });
    return () => {
      cancelled = true;
      anim.stop();
    };
  }, [reduced, progress]);

  if (reduced) return null;
  return (
    <View
      testID={testID}
      pointerEvents="none"
      style={styles.track}
      accessibilityRole="progressbar"
      accessibilityLabel="Uploading"
    >
      <Animated.View
        style={[
          styles.fill,
          { backgroundColor: color, transform: [{ scaleX: progress }] },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: scale(4),
    backgroundColor: colors.dark.border,
  },
  fill: { ...StyleSheet.absoluteFillObject, transformOrigin: 'left' },
});
