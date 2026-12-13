import { uiPalette, colors, withAlpha, radius } from '@/lib/config/theme';
import { PRESSED_OPACITY } from '@/lib/config/motion';
/**
 * LifeStoryModal - Auto-generated narrative of the player's life
 *
 * Reads journal entries, event log, relationships, and stats to produce
 * a shareable, chapter-based "life story" that players can view and share.
 */

import React, { useMemo } from 'react';
import { Modal, View, Text, ScrollView, StyleSheet, Share, Pressable } from 'react-native';
import { X, BookOpen, Share2, ChevronRight } from 'lucide-react-native';
import { useGameState } from '@/contexts/game/GameStateContext';
import { generateLifeStory, generateShareableStory, type LifeStory, type StoryChapter } from '@/lib/lifeMoments/storyGenerator';
import FadeInUp from '@/components/anim/FadeInUp';
import { haptic } from '@/utils/haptics';
import { Z_INDEX } from '@/utils/zIndexConstants';
import { tier1Title, tier2 } from '@/lib/config/hierarchy';
import { fontScale, scale, responsiveBorderRadius } from '@/utils/scaling';
import { useReducedMotion } from '@/hooks/useReducedMotion';

interface Props {
  visible: boolean;
  onClose: () => void;
}

export default function LifeStoryModal({ visible, onClose }: Props) {
  // A11Y-2: sheets fade instead of sliding under Reduce Motion.
  const reducedMotion = useReducedMotion();
  const { gameState } = useGameState();

  const story: LifeStory = useMemo(() => {
    if (!gameState) {
      return { title: 'Your Story', subtitle: '', chapters: [], summary: '' };
    }
    return generateLifeStory(gameState);
  }, [
    gameState?.journal?.length,
    gameState?.eventLog?.length,
    gameState?.relationships?.length,
    gameState?.date?.age,
    gameState?.stats?.money,
  ]);

  const handleShare = async () => {
    if (!gameState) return;
    haptic.success();
    try {
      const text = generateShareableStory(gameState);
      await Share.share({
        message: text,
        title: story.title,
      });
    } catch {
      // User cancelled share
    }
  };

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reducedMotion ? 'fade' : 'slide'}
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.container}>
          {/* Header - flat sheet chrome (VIS-8). It was a violet gradient; the
              satellite accents are retired (blueprint §13), and a story reads
              better on the same quiet surface as its chapters. */}
          <View style={styles.header}>
            <View style={styles.headerContent}>
              <BookOpen size={scale(22)} color={colors.dark.textMuted} />
              <View style={styles.headerText}>
                <Text style={styles.title}>{story.title}</Text>
                <Text style={styles.subtitle}>{story.subtitle}</Text>
              </View>
            </View>
            <View style={styles.headerActions}>
              <Pressable onPress={handleShare} style={({ pressed }) => [styles.shareButton, pressed && { opacity: PRESSED_OPACITY }]} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} accessibilityRole="button" accessibilityLabel="Share life story">
                <Share2 size={20} color={uiPalette.white} />
              </Pressable>
              <Pressable onPress={onClose} style={({ pressed }) => [styles.closeButton, pressed && { opacity: PRESSED_OPACITY }]} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} accessibilityRole="button" accessibilityLabel="Close">
                <X size={22} color={uiPalette.white} />
              </Pressable>
            </View>
          </View>

          {/* Story Content */}
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {story.chapters.length === 0 ? (
              <FadeInUp delay={0}>
                <View style={styles.emptyState}>
                  <BookOpen size={48} color={uiPalette.lightSecondary} />
                  <Text style={styles.emptyTitle}>Your story is just beginning</Text>
                  <Text style={styles.emptyText}>
                    Keep living your life - every week adds to your story. Make choices, build relationships, and pursue your dreams.
                  </Text>
                </View>
              </FadeInUp>
            ) : (
              story.chapters.map((chapter, idx) => (
                <FadeInUp key={idx} delay={idx * 100}>
                  <ChapterCard chapter={chapter} index={idx} />
                </FadeInUp>
              ))
            )}

            {/* Closing */}
            {story.summary ? (
              <FadeInUp delay={story.chapters.length * 100}>
                <View style={styles.closingCard}>
                  <Text style={styles.closingText}>{story.summary}</Text>
                </View>
              </FadeInUp>
            ) : null}

            <View style={{ height: 40 }} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function ChapterCard({ chapter, index }: { chapter: StoryChapter; index: number }) {
  // One shared small-caps kicker, not a rainbow of gradient pills (one colour
  // per chapter carried no meaning - blueprint §13).
  return (
    <View style={styles.chapterCard}>
      <View style={styles.chapterHeader}>
        <Text style={styles.chapterNumber}>Chapter {index + 1}</Text>
        <View style={styles.chapterTitleRow}>
          <Text style={styles.chapterTitle}>{chapter.title}</Text>
          <Text style={styles.chapterAge}>{chapter.ageRange}</Text>
        </View>
      </View>

      {chapter.paragraphs.map((p, i) => (
        <View key={i} style={styles.paragraphRow}>
          <ChevronRight size={14} color={uiPalette.lightMuted} style={{ marginTop: 3 }} />
          <Text style={styles.paragraph}>{p}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: colors.dark.overlay,
    justifyContent: 'flex-end',
  },
  container: {
    flex: 1,
    marginTop: 60,
    backgroundColor: uiPalette.navy,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
    zIndex: Z_INDEX.MODAL,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
    paddingHorizontal: 20,
    backgroundColor: uiPalette.surface,
    // The one hairline that separates two planes (sheet chrome / content).
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.dark.border,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  headerText: {
    marginLeft: 12,
    flex: 1,
  },
  title: {
    ...tier1Title,
    color: uiPalette.white,
  },
  subtitle: {
    fontSize: fontScale(13),
    color: colors.dark.textSecondary,
    marginTop: 2,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  shareButton: {
    padding: 8,
    backgroundColor: colors.dark.surfaceInteractive,
    borderRadius: radius.control,
  },
  closeButton: {
    padding: 8,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
  },
  emptyState: {
    alignItems: 'flex-start',
    paddingVertical: 60,
    paddingHorizontal: 32,
  },
  emptyTitle: {
    ...tier2,
    color: uiPalette.secondary,
    marginTop: 16,
  },
  emptyText: {
    fontSize: fontScale(14),
    color: uiPalette.lightMuted,
    textAlign: 'left',
    marginTop: 8,
    lineHeight: fontScale(20),
  },
  chapterCard: {
    backgroundColor: uiPalette.surface,
    borderRadius: responsiveBorderRadius.xl,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: withAlpha(uiPalette.white, 0.06),
  },
  chapterHeader: {
    marginBottom: 12,
  },
  chapterNumber: {
    fontSize: fontScale(11),
    fontWeight: '600',
    color: colors.dark.textMuted,
    marginBottom: scale(6),
  },
  chapterTitleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  chapterTitle: {
    ...tier2,
    color: uiPalette.lightSurface,
  },
  chapterAge: {
    fontSize: fontScale(13),
    color: uiPalette.lightMuted,
    fontWeight: '500',
  },
  paragraphRow: {
    flexDirection: 'row',
    marginBottom: 8,
    paddingLeft: 4,
  },
  paragraph: {
    fontSize: fontScale(14),
    lineHeight: fontScale(21),
    color: uiPalette.muted,
    marginLeft: 8,
    flex: 1,
  },
  closingCard: {
    backgroundColor: uiPalette.surface,
    borderRadius: responsiveBorderRadius.xl,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.dark.borderStrong,
    marginBottom: 16,
  },
  closingText: {
    fontSize: fontScale(15),
    lineHeight: fontScale(22),
    color: uiPalette.secondary,
    fontStyle: 'italic',
    textAlign: 'left',
  },
});
