import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Sheet from '@/components/ui/Sheet';
import { CHANGELOG, LATEST_VERSION, UPCOMING, type ChangeCategory } from '@/lib/config/changelog';
import { colors, radius } from '@/lib/config/theme';
import { kicker, rhythm, tier2, tier3, tier4 } from '@/lib/config/hierarchy';
import { MIN_TARGET } from '@/components/ui/primitiveFeedback';
import { markWhatsNewSeen } from '@/utils/whatsNewSeen';
import { fontScale, responsiveSpacing, scale } from '@/utils/scaling';
import { PRESSED_OPACITY } from '@/lib/config/motion';

interface WhatsNewModalProps {
  visible: boolean;
  onClose: () => void;
}

/** The sheet is dark-designed in both themes (`surface="dark"`). */
const THEME = colors.dark;

/**
 * The word on each change's tag. ONE neutral chip style for all of them: the
 * word carries the meaning (S1 O2). The tags used to be three hues (green,
 * blue, amber) plus a violet "SOON", four accents competing on one sheet.
 */
export const CATEGORY_LABEL: Record<ChangeCategory, string> = {
  new: 'New',
  improved: 'Improved',
  fixed: 'Fixed',
};
export const UPCOMING_LABEL = 'Soon';

/** At most this many lines per section before "Full notes" (S1 O2). */
export const DIGEST_LINES = 3;

/** A change as the sheet draws it: a tag word, a title and its bullets. */
interface NoteItem {
  tag: string;
  title: string;
  bullets: string[];
}

/** The fixed-width neutral tag, so every title starts on the same x. */
function Tag({ label }: { label: string }) {
  return (
    <View style={styles.tag}>
      {/* One line, shrink-to-fit: the tag column is a FIXED width so every
          title starts on the same x, and a large text size shrinks the word
          instead of widening the box. */}
      <Text style={styles.tagText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
        {label}
      </Text>
    </View>
  );
}

/**
 * One section's notes: the first `DIGEST_LINES` titles, and every change with
 * its bullets behind a "Full notes" disclosure.
 */
function Notes({
  id,
  items,
  full,
  onToggleFull,
}: {
  id: string;
  items: NoteItem[];
  full: boolean;
  onToggleFull: () => void;
}) {
  const hasMore = items.length > DIGEST_LINES || items.some((item) => item.bullets.length > 0);
  const shown = full ? items : items.slice(0, DIGEST_LINES);
  return (
    <View testID={`whats-new-notes-${id}`}>
      {shown.map((change, index) => (
        <View key={`${change.title}-${index}`} style={styles.changeRow}>
          <Tag label={change.tag} />
          <View style={styles.changeTextWrap}>
            <Text style={styles.changeTitle} numberOfLines={full ? undefined : 1}>
              {change.title}
            </Text>
            {full
              ? change.bullets.map((bullet, bulletIndex) => (
                  <Text key={bulletIndex} style={styles.bulletText}>
                    {bullet}
                  </Text>
                ))
              : null}
          </View>
        </View>
      ))}
      {hasMore ? (
        <Pressable
          testID={`whats-new-full-${id}`}
          onPress={onToggleFull}
          accessibilityRole="button"
          accessibilityState={{ expanded: full }}
          accessibilityLabel={full ? 'Hide full notes' : 'Full notes'}
          style={({ pressed }) => [styles.disclosure, pressed && { opacity: PRESSED_OPACITY }]}
        >
          <Text style={styles.disclosureText}>{full ? 'Hide full notes' : 'Full notes'}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * "What's New": the update log, opened from the Main Menu and from Settings.
 *
 * A bottom `Sheet` (S1 O2). The Sheet presents its own Modal, so it works at
 * the root (Main Menu) and NESTED inside the already-presented Settings
 * Modal, the same nesting the old plain Modal relied on.
 *
 * Plain sections: each release is its version line, headline and summary,
 * then at most three short lines (the first change titles) with "Full notes"
 * behind a disclosure. Only the LATEST release is open: a player opening this
 * wants the update they just took. Older releases collapse to their headline
 * and open on a tap, so the log stays complete and one tap deep.
 */
function WhatsNewModal({ visible, onClose }: WhatsNewModalProps) {
  const [openVersions, setOpenVersions] = useState<Record<string, boolean>>({});
  const [fullNotes, setFullNotes] = useState<Record<string, boolean>>({});

  const toggleVersion = useCallback((version: string) => {
    setOpenVersions((prev) => ({ ...prev, [version]: !prev[version] }));
  }, []);

  const toggleFull = useCallback((id: string) => {
    setFullNotes((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  useEffect(() => {
    if (!visible) return;
    // Opening the log counts as "seen" - clears the Main Menu dot.
    void markWhatsNewSeen();
    // Every open starts on the latest release's digest. Carrying the previous
    // session's expansions forward would reopen an old entry above the new one.
    setOpenVersions({});
    setFullNotes({});
  }, [visible]);

  const handleClose = useCallback(() => {
    onClose();
  }, [onClose]);

  return (
    <Sheet
      visible={visible}
      onClose={handleClose}
      variant="bottom"
      surface="dark"
      title="What's new"
      maxHeightFraction={0.92}
      testID="whats-new-sheet"
    >
      {CHANGELOG.map((entry, entryIndex) => {
        const isLatest = entry.version === LATEST_VERSION;
        // The latest entry is always open and never a button. Older ones
        // collapse to their headline until tapped.
        const collapsible = !isLatest;
        const expanded = !collapsible || openVersions[entry.version] === true;
        const items: NoteItem[] = entry.changes.map((change) => ({
          tag: CATEGORY_LABEL[change.category],
          title: change.title,
          bullets: change.bullets,
        }));
        return (
          <View
            key={entry.version}
            testID={`whats-new-release-${entry.version}`}
            style={[styles.section, entryIndex > 0 && styles.sectionDivider]}
          >
            <Pressable
              disabled={!collapsible}
              onPress={collapsible ? () => toggleVersion(entry.version) : undefined}
              accessibilityRole={collapsible ? 'button' : undefined}
              accessibilityState={collapsible ? { expanded } : undefined}
              accessibilityLabel={collapsible ? `Version ${entry.version}, ${entry.headline}` : undefined}
              testID={collapsible ? `whats-new-toggle-${entry.version}` : undefined}
              style={({ pressed }) => [collapsible ? styles.toggle : undefined, pressed && { opacity: PRESSED_OPACITY }]}
            >
              <Text style={styles.versionLine}>
                {isLatest ? `Version ${entry.version}, latest · ${entry.date}` : `Version ${entry.version} · ${entry.date}`}
              </Text>
              {entry.headline ? (
                <Text style={styles.headline} numberOfLines={expanded ? undefined : 2}>
                  {entry.headline}
                </Text>
              ) : null}
            </Pressable>

            {expanded && entry.summary ? <Text style={styles.summary}>{entry.summary}</Text> : null}
            {expanded ? (
              <Notes
                id={entry.version}
                items={items}
                full={fullNotes[entry.version] === true}
                onToggleFull={() => toggleFull(entry.version)}
              />
            ) : null}
          </View>
        );
      })}

      {UPCOMING.length > 0 ? (
        <View style={[styles.section, styles.sectionDivider]} testID="whats-new-upcoming">
          <Text style={styles.versionLine}>Coming next</Text>
          <Text style={styles.summary}>Being worked on right now.</Text>
          <Notes
            id="upcoming"
            items={UPCOMING.map((item) => ({ tag: UPCOMING_LABEL, title: item.title, bullets: item.bullets }))}
            full={fullNotes.upcoming === true}
            onToggleFull={() => toggleFull('upcoming')}
          />
        </View>
      ) : null}

      <Text style={styles.footer}>Thanks for playing DeepLife.</Text>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  section: {
    paddingTop: responsiveSpacing.sm,
    paddingBottom: responsiveSpacing.sm,
  },
  // A structural section divider between releases (all four sides would draw
  // a box; a hairline rule is the allowed divider).
  sectionDivider: {
    marginTop: rhythm.tight,
    paddingTop: rhythm.section,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: THEME.border,
  },
  toggle: {
    minHeight: MIN_TARGET,
    justifyContent: 'center',
  },
  versionLine: {
    ...kicker,
    color: THEME.textMuted,
    marginBottom: rhythm.micro,
  },
  headline: {
    ...tier2,
    color: THEME.text,
  },
  summary: {
    ...tier3,
    color: THEME.textSecondary,
    marginTop: rhythm.micro,
    marginBottom: rhythm.tight,
  },
  changeRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: responsiveSpacing.sm,
    marginTop: rhythm.tight,
  },
  // FIXED width, not minWidth: with `minWidth` the tag grew to fit its word,
  // so a "New" row and an "Improved" row started their titles at different x
  // and the column zig-zagged down the sheet.
  tag: {
    width: scale(76),
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.surfaceElevated,
    paddingHorizontal: responsiveSpacing.sm,
    paddingVertical: scale(2),
    alignItems: 'flex-start',
  },
  tagText: {
    ...tier4,
    color: THEME.textSecondary,
  },
  changeTextWrap: {
    flex: 1,
    gap: rhythm.micro,
  },
  changeTitle: {
    fontSize: fontScale(14),
    lineHeight: fontScale(20),
    fontWeight: '600',
    color: THEME.text,
  },
  bulletText: {
    ...tier3,
    fontSize: fontScale(13),
    lineHeight: fontScale(18),
    color: THEME.textSecondary,
  },
  disclosure: {
    minHeight: MIN_TARGET,
    justifyContent: 'center',
    alignSelf: 'flex-start',
    marginTop: rhythm.micro,
  },
  disclosureText: {
    ...tier3,
    fontWeight: '600',
    color: THEME.textSecondary,
  },
  footer: {
    ...tier4,
    color: THEME.textMuted,
    marginTop: rhythm.section,
    marginBottom: rhythm.micro,
  },
});

export default React.memo(WhatsNewModal);
