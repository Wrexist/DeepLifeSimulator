/**
 * Shared renderer for portraits, editable faces and NPCs: the avataaars face
 * finished as a painted miniature under the studio-night light
 * (`lib/avatar/figurine.ts`). `figure` stands it on a plinth as a bust instead
 * of seating it in a disc.
 */
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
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
import { ART_ZOOM, BLINK, nextBlinkDelay } from '@/lib/avatar/depth';
import { renderAvatarSvg } from '@/lib/avatar/render';
import type { AvatarConfig, AvatarSex } from '@/lib/avatar/types';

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
   * Stand on a plinth as a painted bust: no disc, no circular crop, the base
   * cut to the plinth's top face with a contact shadow under it. For the
   * stages that draw `studioNightArt.plinth` under the avatar, with the
   * avatar's bottom edge on the plinth's top face (ProfileHall's geometry).
   * Implies `backdrop={false}`.
   */
  figure?: boolean;
}

const createArt = (options: Record<string, unknown>) => createAvatar(avataaars, options).toString();

function VectorAvatarImpl({
  config,
  sex,
  age = 25,
  size = 120,
  backdrop = true,
  circular = true,
  alive = false,
  zoom = ART_ZOOM,
  figure = false,
}: VectorAvatarProps) {
  // Every id in the SVG is namespaced with this: on the web target all
  // SvgXml trees share one document, and a list of avatars sharing an id
  // resolves every gradient and clip to the first avatar's.
  const uid = `a${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  // Focused screen, foreground app, Reduce Motion off. Gates both the breath
  // loop and the timer-driven blink.
  // Subscribes only for an `alive` avatar: list avatars stay listener-free.
  const ambient = useAmbientActive(alive);
  const animate = alive && ambient;

  const render = useMemo(() => {
    const build = (extra?: Record<string, unknown>) =>
      renderAvatarSvg(createArt, config, sex, { age, size, zoom, figure, uid, extra });
    return {
      open: build(),
      // Built once alongside the open frame rather than on each blink, so a
      // blink is a string swap and not a regeneration.
      closed: animate ? build({ eyes: ['closed'] }) : null,
    };
  }, [config, sex, age, size, animate, zoom, figure, uid]);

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
      borderRadius: figure ? 0 : circular ? radius : size / 5,
      backgroundColor: backdrop && !figure ? colors.dark.surfaceElevated : 'transparent',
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
