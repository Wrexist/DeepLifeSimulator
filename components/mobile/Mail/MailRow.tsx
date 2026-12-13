/**
 * One list row.
 *
 * Gmail's row is doing more work than it looks: the avatar circle gives the
 * sender an identity you recognise before reading, weight carries unread, and
 * the snippet is what lets you triage without opening. All three matter here -
 * the whole scam mechanic depends on the player noticing that a sender they
 * know is suddenly writing from an address they do not.
 *
 * Which is why the ADDRESS is on the row for unverified senders, not just in
 * the detail view. Hiding it until you open the message would make the tell
 * discoverable only after the decision.
 *
 * The DEADLINE is on the row for the same reason. A letter that settles itself
 * in two weeks rendered identically to a promotional email - the one row in the
 * app with a consequence attached was the one row with nothing to distinguish
 * it. Triage is the point of a list, and you cannot triage what you cannot see.
 */

import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Star, Paperclip, BadgeCheck, Clock } from 'lucide-react-native';
import type { MailMessage } from '@/contexts/game/types';
import { getThemeColors, typography, withAlpha, uiPalette, colors } from '@/lib/config/theme';
import { senderColor, senderInitial } from '@/lib/mail/senders';
import { docDateShort, type MailCalendarAnchor } from '@/lib/mail/format';
import { decisionDeadline } from '@/lib/mail/filters';
import { fontScale, responsiveSpacing, scale, touchTargets } from '@/utils/scaling';
import { mailPalette } from './mailPalette';
import { PRESSED_OPACITY } from '@/lib/config/motion';
import { hitSlopToMinTarget } from '@/utils/touchTargets';
import { textCaps } from '@/lib/config/hierarchy';

interface Props {
  message: MailMessage;
  darkMode: boolean;
  /** Absolute `weeksLived`, for the deadline chip. */
  currentWeek: number;
  /** The HUD's calendar, so the date reads like the rest of the game. */
  calendar?: MailCalendarAnchor;
  /**
   * Where this message lives, shown only when the list spans folders.
   *
   * Search does span them, and a result with no location is a message the
   * player cannot find again - they read "Archive" here or they go hunting.
   */
  folderLabel?: string;
  /**
   * Id-taking, so the list can hand every row the SAME two functions. Closing
   * over the id in the parent's JSX (`onPress={() => open(m.id)}`) allocates a
   * fresh pair per render and defeats the `React.memo` below for all 50 rows.
   */
  onPress: (id: string) => void;
  onToggleStar: (id: string) => void;
}

function MailRow({
  message,
  darkMode,
  currentWeek,
  calendar,
  folderLabel,
  onPress,
  onToggleStar,
}: Props) {
  const theme = getThemeColors(darkMode);
  const mail = mailPalette(darkMode);
  const s = makeStyles(theme, darkMode);
  const unread = !message.read;
  const deadline = decisionDeadline(message, currentWeek);
  // A payslip's bottom line rides on the row, right-aligned and white like
  // Gmail's amount column: it is a figure, not a verdict (S3 A3).
  const payslipAmount =
    message.attachment?.kind === 'payslip' ? message.attachment.total?.value : undefined;
  // A resolved phishing message is struck through: "Scam" when the player fell
  // for it, "Reported" when they caught it. Pure presentation of the stamp the
  // mail action already wrote (`actionTaken`).
  const scamState: 'scam' | 'reported' | null =
    message.scam && message.actionTaken === 'accepted'
      ? 'scam'
      : message.scam && message.actionTaken === 'reported'
        ? 'reported'
        : null;

  return (
    <Pressable
      style={({ pressed }) => [s.row, pressed && { opacity: PRESSED_OPACITY }]}
      onPress={() => onPress(message.id)}
      accessibilityRole="button"
      accessibilityLabel={[
        unread ? 'Unread.' : '',
        message.senderName + '.',
        message.subject + '.',
        deadline ? `Needs a reply, ${deadline.label}.` : '',
        payslipAmount ? `Net pay ${payslipAmount}.` : '',
        scamState === 'scam' ? 'Scam, you acted on it.' : scamState === 'reported' ? 'Reported as phishing.' : '',
        folderLabel ? `In ${folderLabel}.` : '',
      ]
        .filter(Boolean)
        .join(' ')}
      // A11Y-9: the star toggle inside this row is hidden from VoiceOver by the
      // row's label, so it is offered as an action too.
      accessibilityActions={[{ name: 'star', label: message.starred ? 'Remove star' : 'Add star' }]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'star') onToggleStar(message.id);
      }}
    >
      <View style={[s.avatar, { backgroundColor: senderColor(message.senderEmail) }]}>
        <Text style={s.avatarText} maxFontSizeMultiplier={textCaps.chrome}>{senderInitial(message.senderName)}</Text>
      </View>

      <View style={s.body}>
        <View style={s.line}>
          <Text style={[s.sender, unread && s.strong]} numberOfLines={1}>
            {message.senderName}
          </Text>
          {message.verified ? (
            <BadgeCheck size={scale(13)} color={mail.link} />
          ) : null}
          <Text style={[s.date, unread && s.strong]}>{docDateShort(message.atWeek, calendar)}</Text>
        </View>

        <View style={s.line}>
          <Text
            style={[s.subject, unread && s.strong, scamState && s.struck]}
            numberOfLines={1}
            testID={scamState ? 'mail-row-struck' : undefined}
          >
            {message.subject}
          </Text>
          {payslipAmount ? (
            <Text style={s.amount} numberOfLines={1} testID="mail-row-amount">
              {payslipAmount}
            </Text>
          ) : null}
        </View>

        {/* The address is shown for unverified senders only. On a verified one
            it is noise; on an unverified one it is the single most useful thing
            on the row, and it has to be visible BEFORE the message is opened. */}
        {!message.verified ? (
          <Text style={s.address} numberOfLines={1}>
            {message.senderEmail}
          </Text>
        ) : null}

        <View style={s.line}>
          <Text style={s.preview} numberOfLines={1}>
            {message.preview}
          </Text>
          {message.attachment ? (
            <Paperclip size={scale(12)} color={theme.textSecondary} />
          ) : null}
        </View>

        {/* Chips: the deadline, and where the message lives when the list spans
            folders. Full border on all four sides - Hard Rule #7 bans the
            one-sided coloured stripe, and the colour still carries the meaning
            (amber = last week to act). */}
        {deadline || folderLabel || scamState ? (
          <View style={s.chips}>
            {scamState ? (
              <View
                style={[s.chip, scamState === 'scam' ? s.chipScam : s.chipFolder]}
                testID={`mail-row-${scamState}`}
              >
                <Text
                  style={[s.chipText, s.struck, scamState === 'scam' && s.chipTextScam]}
                  numberOfLines={1}
                >
                  {scamState === 'scam' ? 'Scam' : 'Reported'}
                </Text>
              </View>
            ) : null}
            {deadline ? (
              <View style={[s.chip, deadline.urgent ? s.chipUrgent : s.chipDue]}>
                <Clock
                  size={scale(10)}
                  color={deadline.urgent ? mail.warn : theme.textSecondary}
                />
                <Text
                  style={[s.chipText, deadline.urgent && s.chipTextUrgent]}
                  numberOfLines={1}
                >
                  {deadline.label}
                </Text>
              </View>
            ) : null}
            {folderLabel ? (
              <View style={[s.chip, s.chipFolder]}>
                <Text style={s.chipText} numberOfLines={1}>
                  {folderLabel}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>

      <Pressable
        onPress={() => onToggleStar(message.id)}
        style={({ pressed }) => [s.star, pressed && { opacity: PRESSED_OPACITY }]}
        hitSlop={hitSlopToMinTarget(scale(17) + scale(4))}
        accessibilityRole="button"
        accessibilityLabel={message.starred ? 'Remove star' : 'Add star'}
      >
        <Star
          size={scale(17)}
          color={message.starred ? mail.star : theme.textSecondary}
          fill={message.starred ? mail.star : 'transparent'}
        />
      </Pressable>
    </Pressable>
  );
}

const makeStyles = (theme: ReturnType<typeof getThemeColors>, darkMode: boolean) => {
  const mail = mailPalette(darkMode);
  return StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      paddingHorizontal: responsiveSpacing.md,
      paddingVertical: responsiveSpacing.sm,
      gap: responsiveSpacing.sm,
      minHeight: touchTargets.minimum,
      // Row separators are a structural divider, which Hard Rule #7 explicitly
      // allows - they are not a decorative accent stripe.
      borderBottomWidth: 1,
      borderBottomColor: darkMode ? withAlpha(uiPalette.white, 0.06) : withAlpha(colors.palette.black, 0.06),
    },
    avatar: {
      width: scale(36),
      height: scale(36),
      borderRadius: scale(18),
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: scale(2),
    },
    avatarText: {
      color: mail.onAccent,
      fontSize: fontScale(15),
      fontWeight: '600',
    },
    body: { flex: 1, gap: scale(1) },
    line: { flexDirection: 'row', alignItems: 'center', gap: scale(5) },
    sender: { flex: 1, fontSize: fontScale(14), color: theme.text },
    date: { fontSize: fontScale(11), color: theme.textSecondary },
    subject: { flex: 1, fontSize: fontScale(13), color: theme.text },
    // Gmail's amount column: white, tabular, never the "good" green.
    amount: {
      fontSize: fontScale(13),
      fontWeight: '600',
      color: theme.text,
      fontVariant: ['tabular-nums'],
    },
    // A resolved phishing message: struck and muted, so it reads as settled.
    struck: { textDecorationLine: 'line-through', color: theme.textSecondary },
    address: { fontSize: fontScale(11), color: theme.textSecondary },
    preview: { flex: 1, fontSize: fontScale(12), color: theme.textSecondary },
    // Unread weight. The one weight step on this row - everything else is
    // regular, so bold means "not read yet" and nothing else.
    strong: { fontWeight: typography.weight.bold, color: theme.text },
    chips: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: scale(5),
      marginTop: scale(4),
    },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: scale(3),
      paddingHorizontal: scale(7),
      paddingVertical: scale(2),
      borderRadius: scale(9),
      borderWidth: 1,
    },
    chipDue: {
      borderColor: mail.border,
      backgroundColor: darkMode ? withAlpha(uiPalette.white, 0.03) : withAlpha(colors.palette.black, 0.02),
    },
    chipUrgent: {
      borderColor: mail.warnBorder,
      backgroundColor: mail.warnSurface,
    },
    chipFolder: {
      borderColor: mail.border,
      backgroundColor: 'transparent',
    },
    chipScam: {
      borderColor: mail.negative,
      backgroundColor: 'transparent',
    },
    chipText: { fontSize: fontScale(10), fontWeight: '600', color: theme.textSecondary },
    chipTextScam: { color: mail.negative },
    chipTextUrgent: { color: mail.warn },
    star: {
      paddingLeft: scale(4),
      paddingTop: scale(4),
      alignSelf: 'flex-start',
    },
  });
};

export default React.memo(MailRow);
