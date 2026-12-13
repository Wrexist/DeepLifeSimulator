import { AppBackButton } from '@/components/ui/AppHeader';
import { PRESSED_OPACITY } from '@/lib/config/motion';
/**
 * One open message.
 *
 * The layout follows Gmail's: subject first, then a sender block with an avatar
 * and the full address, then the body, then anything attached.
 *
 * Two things are deliberate and specific to this game:
 *
 * **The address is always shown in full**, never collapsed behind the display
 * name. A lookalike domain is the primary tell, and hiding it one tap deeper
 * would make the mechanic a trivia question rather than an observation.
 *
 * **The tells are revealed after resolution either way** - whether the player
 * fell for it or reported it. Showing them only on a loss would make the
 * feature feel like a punishment with a lecture attached; showing them on a
 * correct call is what tells a careful player their care was real.
 */

import React from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import {
  Archive,
  BadgeCheck,
  Star,
  Trash2,
  ShieldAlert,
  ShieldCheck,
  TriangleAlert,
} from 'lucide-react-native';
import type { MailMessage } from '@/contexts/game/types';
import { getThemeColors, withAlpha, uiPalette } from '@/lib/config/theme';
import { senderColor, senderInitial } from '@/lib/mail/senders';
import { docDate, docMoney, type MailCalendarAnchor } from '@/lib/mail/format';
import { decisionDeadline } from '@/lib/mail/filters';
import MailDocument from './MailDocument';
import { mailPalette } from './mailPalette';
import {
  fontScale,
  responsiveSpacing,
  scale,
  responsiveBorderRadius,
  touchTargets,
  getAppScreenBottomPadding,
} from '@/utils/scaling';

interface Props {
  message: MailMessage;
  darkMode: boolean;
  bottomInset: number;
  /**
   * Extra bottom clearance for the tab layout's floating "N decisions waiting"
   * pill, which is rendered by `(tabs)/_layout.tsx` at `bottom: scale(88)` and
   * is NOT hidden while a sub-app is open. `getAppScreenBottomPadding` reserves
   * only the home indicator - deliberately, so sticky composers can sit against
   * it - so nothing in the shared helper accounts for the pill, and it landed
   * directly on top of this screen's dispute button.
   *
   * Passed in rather than assumed so the space is only reserved when a decision
   * is actually pending; otherwise every message would end in a blank strip.
   */
  pillClearance: number;
  onBack: () => void;
  onToggleStar: () => void;
  onArchive: () => void;
  onDelete: () => void;
  onReport: () => void;
  onAct: () => void;
  onDispute: () => void;
  /** Take one of the decision's choices. */
  onChoose: (choiceId: string) => void;
  /** Current absolute week, for the countdown on an open decision. */
  currentWeek: number;
  /** The HUD's calendar, so the header date reads like the rest of the game. */
  calendar?: MailCalendarAnchor;
  /**
   * Earlier messages in the same thread, oldest first.
   *
   * Rendered as a collapsed trail above the open message, the way a mail client
   * shows what came before. Threads exist only where the game genuinely replied
   * - a manager answering an outside offer - so a trail here means a
   * conversation happened, not that a field was set.
   */
  thread: MailMessage[];
}

function MailDetail({
  message,
  darkMode,
  bottomInset,
  pillClearance,
  onBack,
  onToggleStar,
  onArchive,
  onDelete,
  onReport,
  onAct,
  onDispute,
  onChoose,
  currentWeek,
  calendar,
  thread,
}: Props) {
  const theme = getThemeColors(darkMode);
  const pal = mailPalette(darkMode);
  const s = makeStyles(theme, darkMode);

  const resolved = !!message.actionTaken;
  const lost = message.lostAmount ?? 0;

  return (
    <View style={s.container}>
      <View style={s.toolbar}>
        <AppBackButton onBack={onBack} label="Back to mail" />
        <View style={s.toolSpacer} />
        <Pressable
          onPress={onArchive}
          style={({ pressed }) => [s.toolBtn, pressed && { opacity: PRESSED_OPACITY }]}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel="Archive"
        >
          <Archive size={scale(19)} color={theme.text} />
        </Pressable>
        <Pressable
          onPress={onDelete}
          style={({ pressed }) => [s.toolBtn, pressed && { opacity: PRESSED_OPACITY }]}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel="Delete"
        >
          <Trash2 size={scale(19)} color={theme.text} />
        </Pressable>
        <Pressable
          onPress={onToggleStar}
          style={({ pressed }) => [s.toolBtn, pressed && { opacity: PRESSED_OPACITY }]}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel={message.starred ? 'Remove star' : 'Add star'}
        >
          <Star
            size={scale(19)}
            color={message.starred ? pal.star : theme.text}
            fill={message.starred ? pal.star : 'transparent'}
          />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={[
          s.scroll,
          { paddingBottom: getAppScreenBottomPadding(bottomInset) + pillClearance },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={s.subject}>{message.subject}</Text>

        {thread.length > 0 ? (
          <View style={s.thread}>
            <Text style={s.threadHead}>
              Earlier in this thread · {thread.length}
            </Text>
            {thread.map((earlier) => (
              <View key={earlier.id} style={s.threadRow}>
                <Text style={s.threadSender} numberOfLines={1}>
                  {earlier.senderName}
                </Text>
                <Text style={s.threadSubject} numberOfLines={1}>
                  {earlier.subject}
                </Text>
                <Text style={s.threadSnippet} numberOfLines={2}>
                  {earlier.preview || earlier.body}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        <View style={s.senderRow}>
          <View style={[s.avatar, { backgroundColor: senderColor(message.senderEmail) }]}>
            <Text style={s.avatarText}>{senderInitial(message.senderName)}</Text>
          </View>
          <View style={s.senderBody}>
            <View style={s.senderLine}>
              <Text style={s.senderName} numberOfLines={1}>
                {message.senderName}
              </Text>
              {message.verified ? (
                <BadgeCheck size={scale(14)} color={pal.link} />
              ) : null}
            </View>
            <Text style={s.senderEmail} numberOfLines={1}>
              {message.senderEmail}
            </Text>
            <Text style={s.date}>{docDate(message.atWeek, calendar)}</Text>
          </View>
        </View>

        {/* An unverified sender gets a standing, neutral note - on EVERY
            unverified message, not only the fraudulent ones. A warning that
            appears exactly when something is a scam is not a warning, it is
            the answer. */}
        {!message.verified ? (
          <View style={s.unverified}>
            <ShieldAlert size={scale(15)} color={pal.warn} />
            <Text style={s.unverifiedText}>
              This sender is not verified. Check the address against mail you know is genuine.
            </Text>
          </View>
        ) : null}

        <Text style={s.body}>{message.body}</Text>

        {message.attachment ? (
          <MailDocument attachment={message.attachment} darkMode={darkMode} />
        ) : null}

        {/* The scam's call to action, before resolution. */}
        {message.action && !resolved ? (
          <View style={s.actions}>
            <Pressable
              style={({ pressed }) => [s.actionBtn, message.action?.kind === 'danger' ? s.dangerBtn : s.safeBtn, pressed && { opacity: PRESSED_OPACITY }]}
              onPress={onAct}
              accessibilityRole="button"
              accessibilityLabel={message.action.label}
            >
              <Text style={s.actionBtnText}>{message.action.label}</Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [s.actionBtn, s.reportBtn, pressed && { opacity: PRESSED_OPACITY }]}
              onPress={onReport}
              accessibilityRole="button"
              accessibilityLabel="Report phishing"
            >
              <ShieldCheck size={scale(15)} color={pal.positive} />
              <Text style={s.reportBtnText}>Report phishing</Text>
            </Pressable>
          </View>
        ) : null}

        {/* Reporting stays available on ordinary mail too - a mechanic that only
            offers the button on the scam has already given the game away. */}
        {!message.action && message.folder !== 'spam' ? (
          <Pressable
            style={({ pressed }) => [s.actionBtn, s.reportBtn, s.reportAlone, pressed && { opacity: PRESSED_OPACITY }]}
            onPress={onReport}
            accessibilityRole="button"
            accessibilityLabel="Report phishing"
          >
            <ShieldCheck size={scale(15)} color={pal.positive} />
            <Text style={s.reportBtnText}>Report phishing</Text>
          </Pressable>
        ) : null}

        {/* A decision with a deadline - the thing mail can do that no other
            surface in this game can. Every other decision channel covers the
            screen and demands an answer; this one waits. */}
        {message.decision && !message.decision.chosenId ? (
          <View style={s.decision}>
            {/* Same helper the list row uses. Two expressions rounding the
                same subtraction is how "1 weeks" ships. */}
            <Text style={s.deadline}>
              {decisionDeadline(message, currentWeek)?.label ?? 'Awaiting your reply'}
            </Text>
            {message.decision.choices.map((choice) => (
              <Pressable
                key={choice.id}
                style={({ pressed }) => [s.choiceBtn,
                  choice.kind === 'primary' && s.choicePrimary, pressed && { opacity: PRESSED_OPACITY }]}
                onPress={() => onChoose(choice.id)}
                accessibilityRole="button"
                accessibilityLabel={choice.label}
              >
                <Text
                  style={[
                    s.choiceLabel,
                    choice.kind === 'primary' && s.choiceLabelPrimary,
                  ]}
                >
                  {choice.label}
                </Text>
                {choice.detail ? (
                  <Text
                    style={[
                      s.choiceDetail,
                      choice.kind === 'primary' && s.choiceDetailPrimary,
                    ]}
                  >
                    {choice.detail}
                  </Text>
                ) : null}
              </Pressable>
            ))}
            {/* Naming the default is the whole point of a deadline. A silent
                lapse would be a trap; a stated one is a choice to make later. */}
            <Text style={s.lapseNote}>
              If you do not reply:{' '}
              {message.decision.choices.find((c) => c.id === message.decision!.lapseChoiceId)
                ?.label ?? 'nothing happens'}
              .
            </Text>
          </View>
        ) : null}

        {message.decision?.chosenId ? (
          <View style={s.outcome}>
            <View style={s.outcomeHead}>
              <ShieldCheck size={scale(16)} color={pal.positive} />
              <Text style={s.outcomeTitle}>
                {message.decision.resolvedAs === 'lapsed' ? 'Expired' : 'Answered'}
              </Text>
            </View>
            <Text style={s.tellText}>{message.decision.outcome}</Text>
          </View>
        ) : null}

        {/* Outcome + the tells, once resolved either way. */}
        {resolved && message.scam ? (
          <View style={s.outcome}>
            <View style={s.outcomeHead}>
              {message.actionTaken === 'accepted' ? (
                <TriangleAlert size={scale(16)} color={pal.negative} />
              ) : (
                <ShieldCheck size={scale(16)} color={pal.positive} />
              )}
              <Text style={s.outcomeTitle}>
                {message.actionTaken === 'accepted'
                  ? lost > 0
                    ? `This was a scam. ${docMoney(lost)} was taken.`
                    : 'This was a scam. There was nothing to take.'
                  : 'Correct - this was a scam. Nothing was taken.'}
              </Text>
            </View>

            <Text style={s.tellsHead}>What gave it away</Text>
            {message.scam.tells.map((tell) => (
              <Text key={tell} style={s.tellText}>
                {tell}
              </Text>
            ))}

            {message.actionTaken === 'accepted' && lost > 0 && !message.disputed ? (
              <Pressable
                style={({ pressed }) => [s.actionBtn, s.disputeBtn, pressed && { opacity: PRESSED_OPACITY }]}
                onPress={onDispute}
                accessibilityRole="button"
                accessibilityLabel="Dispute the charge with your bank"
              >
                <Text style={s.disputeBtnText}>Dispute the charge with your bank</Text>
              </Pressable>
            ) : null}

            {message.disputed ? (
              <Text style={s.disputedNote}>
                Disputed. The bank recovered part of the loss - a dispute can only be
                filed once per charge.
              </Text>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const makeStyles = (theme: ReturnType<typeof getThemeColors>, darkMode: boolean) => {
  const pal = mailPalette(darkMode);
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: pal.bg },
    toolbar: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: responsiveSpacing.sm,
      paddingVertical: responsiveSpacing.sm,
      gap: responsiveSpacing.xs,
    },
    toolBtn: {
      minWidth: touchTargets.minimum,
      minHeight: touchTargets.minimum,
      alignItems: 'center',
      justifyContent: 'center',
    },
    toolSpacer: { flex: 1 },
    scroll: { paddingHorizontal: responsiveSpacing.md },
    subject: {
      fontSize: fontScale(20),
      fontWeight: '600',
      color: theme.text,
      marginBottom: responsiveSpacing.md,
    },
    senderRow: { flexDirection: 'row', gap: responsiveSpacing.sm, alignItems: 'center' },
    avatar: {
      width: scale(40),
      height: scale(40),
      borderRadius: scale(20),
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarText: { color: pal.onAccent, fontSize: fontScale(17), fontWeight: '600' },
    senderBody: { flex: 1 },
    senderLine: { flexDirection: 'row', alignItems: 'center', gap: scale(5) },
    senderName: { fontSize: fontScale(14), fontWeight: '600', color: theme.text },
    senderEmail: { fontSize: fontScale(12), color: theme.textSecondary },
    date: { fontSize: fontScale(11), color: theme.textSecondary, marginTop: scale(1) },
    unverified: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: responsiveSpacing.xs,
      marginTop: responsiveSpacing.md,
      padding: responsiveSpacing.sm,
      borderRadius: responsiveBorderRadius.sm,
      borderWidth: 1,
      borderColor: darkMode ? 'rgba(253,214,99,0.35)' : 'rgba(176,96,0,0.3)',
      backgroundColor: darkMode ? 'rgba(253,214,99,0.08)' : 'rgba(176,96,0,0.06)',
    },
    unverifiedText: {
      flex: 1,
      fontSize: fontScale(12),
      lineHeight: fontScale(16),
      color: pal.warn,
    },
    body: {
      marginTop: responsiveSpacing.md,
      fontSize: fontScale(14),
      lineHeight: fontScale(21),
      color: theme.text,
    },
    actions: { marginTop: responsiveSpacing.md, gap: responsiveSpacing.sm },
    actionBtn: {
      minHeight: touchTargets.minimum,
      borderRadius: responsiveBorderRadius.full,
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'row',
      gap: scale(6),
      paddingHorizontal: responsiveSpacing.md,
    },
    dangerBtn: { backgroundColor: pal.linkStrong },
    safeBtn: { backgroundColor: pal.linkStrong },
    actionBtnText: { color: pal.onAccent, fontSize: fontScale(14), fontWeight: '600' },
    reportBtn: {
      borderWidth: 1,
      borderColor: darkMode ? 'rgba(129,201,149,0.4)' : 'rgba(24,128,56,0.35)',
      backgroundColor: 'transparent',
    },
    reportAlone: { marginTop: responsiveSpacing.md },
    reportBtnText: {
      color: pal.positive,
      fontSize: fontScale(13),
      fontWeight: '600',
    },
    thread: {
      marginBottom: responsiveSpacing.md,
      padding: responsiveSpacing.sm,
      borderRadius: responsiveBorderRadius.md,
      borderWidth: 1,
      borderColor: pal.border,
      gap: responsiveSpacing.xs,
    },
    threadHead: {
      fontSize: fontScale(11),
      fontWeight: '600',
      color: theme.textSecondary,
    },
    threadRow: { gap: scale(1) },
    threadSender: { fontSize: fontScale(12), fontWeight: '600', color: theme.text },
    threadSubject: { fontSize: fontScale(12), color: theme.text },
    threadSnippet: {
      fontSize: fontScale(11),
      lineHeight: fontScale(16),
      color: theme.textSecondary,
    },
    decision: {
      marginTop: responsiveSpacing.md,
      gap: responsiveSpacing.sm,
    },
    deadline: {
      fontSize: fontScale(11),
      fontWeight: '600',
      color: pal.warn,
    },
    choiceBtn: {
      minHeight: touchTargets.minimum,
      justifyContent: 'center',
      paddingHorizontal: responsiveSpacing.md,
      paddingVertical: responsiveSpacing.sm,
      borderRadius: responsiveBorderRadius.md,
      borderWidth: 1,
      borderColor: pal.border,
    },
    choicePrimary: { backgroundColor: pal.linkStrong, borderColor: pal.linkStrong },
    choiceLabel: { fontSize: fontScale(14), fontWeight: '600', color: theme.text },
    choiceLabelPrimary: { color: pal.onAccent },
    choiceDetail: {
      marginTop: scale(2),
      fontSize: fontScale(12),
      lineHeight: fontScale(16),
      color: theme.textSecondary,
    },
    choiceDetailPrimary: { color: withAlpha(uiPalette.white, 0.85) },
    lapseNote: {
      fontSize: fontScale(11),
      lineHeight: fontScale(16),
      color: theme.textSecondary,
      fontStyle: 'italic',
    },
    outcome: {
      marginTop: responsiveSpacing.md,
      padding: responsiveSpacing.md,
      borderRadius: responsiveBorderRadius.md,
      borderWidth: 1,
      borderColor: pal.border,
      backgroundColor: pal.surfaceMuted,
      gap: responsiveSpacing.xs,
    },
    outcomeHead: { flexDirection: 'row', alignItems: 'center', gap: scale(6) },
    outcomeTitle: { flex: 1, fontSize: fontScale(14), fontWeight: '600', color: theme.text },
    tellsHead: {
      marginTop: responsiveSpacing.sm,
      fontSize: fontScale(11),
      fontWeight: '600',
      color: theme.textSecondary,
    },
    tellText: {
      fontSize: fontScale(12),
      lineHeight: fontScale(18),
      color: theme.text,
    },
    disputeBtn: {
      marginTop: responsiveSpacing.sm,
      borderWidth: 1,
      borderColor: darkMode ? 'rgba(138,180,248,0.45)' : 'rgba(26,115,232,0.4)',
    },
    disputeBtnText: {
      color: pal.link,
      fontSize: fontScale(13),
      fontWeight: '600',
    },
    disputedNote: {
      marginTop: responsiveSpacing.xs,
      fontSize: fontScale(12),
      lineHeight: fontScale(17),
      color: theme.textSecondary,
    },
  });
};

export default React.memo(MailDetail);
