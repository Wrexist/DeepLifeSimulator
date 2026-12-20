/**
 * Shared renderer for portraits, editable faces and NPCs.
 *
 * Since 2026-12-20 (owner decision, `lib/avatar/bust.ts`) the avatar is a
 * sculpted bust: this resolves the closest bust for the config at this age
 * and draws it (`BustAvatar`). The drawn avataaars face below (`VectorArt`)
 * is the fallback for a bust the shipped set does not have yet, and what the
 * appearance editor's option thumbnails draw (`drawn`), since a fixed set of
 * busts cannot show the difference between, say, two mouths.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { useAmbientActive } from '@/hooks/useAmbientActive';
import { colors } from '@/lib/config/theme';
import { createAvatar } from '@dicebear/core';
// Imported from its OWN package, not from `@dicebear/collection`. The
// collection is a barrel that re-exports all 30 styles (~6 MB on disk), and
// relying on the bundler to shake 29 of them out of a release build is not a
// bet worth taking. This pulls one 308 KB package.
import * as avataaars from '@dicebear/avataaars';
import { buildStyleOptions } from '@/lib/avatar/style';
import { ART_ZOOM, BLINK, frameArt, nextBlinkDelay } from '@/lib/avatar/depth';
import { applyChildProportions } from '@/lib/avatar/proportions';
import { ageEffects } from '@/lib/avatar/aging';
import { normalizeAvatar } from '@/lib/avatar/random';
import type { AvatarConfig, AvatarSex } from '@/lib/avatar/types';
import BustAvatar, { bustFor } from './BustAvatar';

export interface VectorAvatarProps {
  config: AvatarConfig;
  sex: AvatarSex;
  /** Drives greying, hair thinning and glasses likelihood. */
  age?: number;
  /** Rendered width and height in px. */
  size?: number;
  /** Draws the shared matte surface behind the art. */
  backdrop?: boolean;
  /** Uses a circular crop; otherwise a rounded square. */
  circular?: boolean;
  /**
   * Blink and breathe.
   *
   * OFF by default, and that is deliberate: a contacts list or a family tree
   * mounts dozens of avatars, and dozens of independent timers is a battery
   * and jank cost for motion nobody is looking at. Turn it on for the one
   * avatar a screen is ABOUT - the creator's hero, the identity card.
   */
  alive?: boolean;
  /**
   * How tightly the art is framed on the head. Defaults to `ART_ZOOM`, the
   * portrait framing every avatar in the game uses.
   *
   * Pulled back only by the appearance editor's OUTFIT previews. The default
   * framing centres the head, so a circular thumbnail shows a sliver of collar
   * and nothing else - four different outfits rendered as four identical
   * headshots, which is the exact "you cannot see what you are choosing"
   * problem that editor exists to fix. Everything else wants the portrait.
   */
  zoom?: number;
  /**
   * Stand on a plinth as a whole bust instead of a head in a disc. For the
   * stages that draw `studioNightArt.plinth` under the avatar, with the
   * avatar box's bottom on the plinth's top face (ProfileHall's geometry).
   * Ignored by the drawn fallback, which stays a disc.
   */
  figure?: boolean;
  /**
   * Always draw the vector face, never a bust. Only for the appearance
   * editor's option thumbnails, where each thumbnail must show the one field
   * it changes.
   */
  drawn?: boolean;
}

function VectorAvatarImpl(props: VectorAvatarProps) {
  const { config, sex, age = 25, size = 120, backdrop = true, circular = true, figure = false, drawn = false } = props;
  const bust = useMemo(() => (drawn ? undefined : bustFor(config, age, sex)), [drawn, config, age, sex]);
  if (bust) {
    return <BustAvatar bust={bust} size={size} mode={figure ? 'figure' : 'disc'} backdrop={backdrop} circular={circular} />;
  }
  return <VectorArt {...props} />;
}

function VectorArt({
  config,
  sex,
  age = 25,
  size = 120,
  backdrop = true,
  circular = true,
  alive = false,
  zoom = ART_ZOOM,
}: VectorAvatarProps) {
  // Focused screen, foreground app, Reduce Motion off. Gates both the breath
  // loop and the timer-driven blink.
  // Subscribes only for an `alive` avatar: list avatars stay listener-free.
  const ambient = useAmbientActive(alive);
  const animate = alive && ambient;

  const render = useMemo(() => {
    const safe = normalizeAvatar(config);
    const effects = ageEffects(age, sex);
    const options = buildStyleOptions(safe, sex, effects);
    // Proportions run on the RAW art, before framing: they move the art's own
    // layer groups, which `frameArt` then wraps as a whole.
    const build = (extra?: Record<string, unknown>) =>
      frameArt(
        applyChildProportions(createAvatar(avataaars, { size, ...options, ...extra }).toString(), age),
        zoom
      );
    return {
      open: build(),
      // Built once alongside the open frame rather than on each blink, so a
      // blink is a string swap and not a regeneration.
      closed: animate ? build({ eyes: ['closed'] }) : null,
    };
  }, [config, sex, age, size, animate, zoom]);

  const [blinking, setBlinking] = useState(false);
  useEffect(() => {
    setBlinking(false);
    if (!animate) return;
    let openTimer: ReturnType<typeof setTimeout>;
    let closeTimer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      openTimer = setTimeout(() => {
        setBlinking(true);
        closeTimer = setTimeout(() => {
          setBlinking(false);
          schedule();
        }, BLINK.closedMs);
      }, nextBlinkDelay());
    };
    schedule();
    return () => {
      clearTimeout(openTimer);
      clearTimeout(closeTimer);
    };
  }, [animate]);

  // A slow breath. Native-driven, so it costs nothing on the JS thread.
  const breath = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!animate) {
      breath.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breath, { toValue: 1, duration: 1900, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(breath, { toValue: 0, duration: 1900, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => { loop.stop(); breath.setValue(0); };
  }, [animate, breath]);

  const xml = animate && blinking && render.closed ? render.closed : render.open;
  const radius = size / 2;
  const scale = breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.018] });

  return (
    <View style={[styles.root, {
      width: size, height: size,
      borderRadius: circular ? radius : size / 5,
      backgroundColor: backdrop ? colors.dark.surfaceElevated : 'transparent',
    }]}>
      <Animated.View style={[styles.art, animate ? { transform: [{ scale }] } : null]}>
        <SvgXml xml={xml} width={size} height={size} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  art: {
    ...StyleSheet.absoluteFillObject,
  },
});

/**
 * Memoized: the family tree and contacts list mount dozens of these at once,
 * and regenerating the SVG string on every parent render is the expensive part.
 */
const VectorAvatar = React.memo(VectorAvatarImpl);
VectorAvatar.displayName = 'VectorAvatar';

export default VectorAvatar;
