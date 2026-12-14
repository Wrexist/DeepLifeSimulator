import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Animated } from 'react-native';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { armRefuseTarget, disarmRefuseTarget, runArmed, runRefuseShake, signalRefusal, type RefuseTarget } from '@/utils/refuse';
import type { PreviewVital } from '@/utils/ringPreview';

/**
 * A control that shakes when a gate says no (IM1-02, `utils/refuse.ts`).
 *
 *   const { shakeStyle, armedPress, refuse } = useRefuseShake();
 *   <Animated.View style={shakeStyle}>
 *     <Pressable onPress={() => armedPress(onPress)} />
 *   </Animated.View>
 *
 * `armedPress(fn)` runs the press handler with this control armed, so a
 * refusal toast its synchronous part raises (several modules away) finds it;
 * the arm drops right after, and a press-in that turns into a scroll never
 * arms at all. `refuse(lacking?)` refuses directly. Reduce Motion: no shake, the haptic and
 * the ring still answer. Native driver, translateX only.
 */
export function useRefuseShake() {
  const reduced = useReducedMotion();
  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;
  const offset = useRef(new Animated.Value(0)).current;
  const target = useMemo<RefuseTarget>(
    () => ({ shake: () => runRefuseShake(offset, reducedRef.current) }),
    [offset],
  );
  useEffect(() => () => disarmRefuseTarget(target), [target]);
  const arm = useCallback(() => armRefuseTarget(target), [target]);
  const armedPress = useCallback(<T,>(fn: () => T): T => runArmed(target, fn), [target]);
  const refuse = useCallback(
    (lacking?: PreviewVital | null, message?: string) => {
      armRefuseTarget(target);
      return signalRefusal({ lacking, message });
    },
    [target],
  );
  const shakeStyle = useMemo(() => ({ transform: [{ translateX: offset }] }), [offset]);
  return { offset, shakeStyle, arm, armedPress, refuse } as const;
}

export default useRefuseShake;
