import { uiPalette, accent, colors, withAlpha, typography } from '@/lib/config/theme';
import { PRESSED_OPACITY } from '@/lib/config/motion';
/**
 * DM System Component for Social App
 * 
 * Features mysterious messages with clues, discoveries, and secrets
 * Players receive DMs from random people giving hints about:
 * - Hidden locations
 * - Secret items
 * - Money opportunities
 * - Career hints
 * - Relationship advice
 * - Easter eggs
 */
import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import {
 View,
 Text,
 StyleSheet,
 ScrollView,
 Modal,
 TextInput,
 KeyboardAvoidingView,
 Platform,
 Pressable,
} from 'react-native';
import {
 ArrowLeft,
 Mail,
 Send,
 Lock,
 Gift,
 MapPin,
 DollarSign,
 Briefcase,
 Heart,
 Sparkles,
 CheckCircle,
 Star,
 MessageCircle,
 Search,
 Eye,
} from 'lucide-react-native';
import { useGame } from '@/contexts/GameContext';
import { applyMoneyDelta } from '@/contexts/game/actions/MoneyActions';
import { useTimerManager } from '@/hooks/useTimerManager';
import { scale, fontScale } from '@/utils/scaling';
import { getPlatformShadows } from '@/utils/glassmorphismStyles';
import type { DMConversation, DMMessage } from '@/contexts/game/types';
import CharacterAvatar from '@/components/avatar/CharacterAvatar';
import { fnv1a32 } from '@/utils/seededRoll';
import { useAppBack } from '@/hooks/useAppBack';

// DMConversation & DMMessage are shared with game state and imported from
// contexts/game/types so the persisted inbox + threads share one definition.
type ClueType = 'location'|'money'|'career'|'relationship'|'item'|'secret'|'quest';

interface ClueData {
 hint: string;
 reward?: string;
 action?: string;
 destination?: string;
 requirement?: string;
 completed?: boolean;
}

// Mysterious contacts that send clues
const MYSTERIOUS_CONTACTS: Omit<DMConversation, 'id'|'lastMessage'|'timestamp'|'unreadCount'|'isPinned'>[] = [
 {
 senderName: 'The Informant',
 senderHandle: 'shadow_info',
 senderAvatar: '',
 isVerified: false,
 isMysterious: true,
 clueType: 'money',
 },
 {
 senderName: 'Career Whisperer',
 senderHandle: 'career_insider',
 senderAvatar: '',
 isVerified: true,
 isMysterious: true,
 clueType: 'career',
 },
 {
 senderName: 'Anonymous Traveler',
 senderHandle: 'world_seeker',
 senderAvatar: '',
 isVerified: false,
 isMysterious: true,
 clueType: 'location',
 },
 {
 senderName: 'Love Oracle',
 senderHandle: 'heart_guide',
 senderAvatar: '',
 isVerified: false,
 isMysterious: true,
 clueType: 'relationship',
 },
 {
 senderName: 'Treasure Hunter',
 senderHandle: 'finder_keeper',
 senderAvatar: '',
 isVerified: true,
 isMysterious: true,
 clueType: 'item',
 },
 {
 senderName: 'The Curator',
 senderHandle: 'hidden_knowledge',
 senderAvatar: '',
 isVerified: false,
 isMysterious: true,
 clueType: 'secret',
 },
 {
 senderName: 'Quest Master',
 senderHandle: 'adventure_awaits',
 senderAvatar: '',
 isVerified: true,
 isMysterious: true,
 clueType: 'quest',
 },
];

// One-time cash tip paid the first time each mysterious contact's clue is
// revealed. Kept modest so the seven contacts can't bankroll a run, and gated
// one-time by the persisted `revealedDMClues` flag (see handleRevealClue).
const CLUE_REWARD_CASH: Record<ClueType, number> = {
 money: 500,
 career: 400,
 location: 300,
 relationship: 300,
 item: 350,
 secret: 450,
 quest: 600,
};

// Clue templates by type. Every clue references a mechanic that actually exists
// in this week-based sim - no intraday stock timing, casino, or calendar-day
// drops - so acting on a tip always leads somewhere real.
const CLUE_TEMPLATES: Record<ClueType, { message: string; hint: string; reward: string; action: string }[]> = {
 money: [
 {
 message: "The Stocks app moves every week. Buy the dips, hold the winners, and let patience beat the panic sellers.",
 hint: "Invest through the Stocks app",
 reward: "A stronger portfolio",
 action: "Open the Stocks app and invest"},
 {
 message:"Rental property pays you passively every single week. One solid building in the Real Estate app beats a dozen risky bets.",
 hint: "Passive income from property",
 reward: "Weekly rental income",
 action: "Buy a rental in the Real Estate app"},
 {
 message:"Park spare cash in a Bank savings account - the interest compounds every week while you get on with your life.",
 hint: "Savings interest compounds weekly",
 reward: "Compounding interest",
 action: "Deposit savings in the Bank app"},
 {
 message:"Want real leverage? Finish the Entrepreneurship course, then found your own company - it turns your skills into weekly revenue.",
 hint: "Companies pay weekly revenue",
 reward: "Business income",
 action: "Study Entrepreneurship, then found a company"},
 ],
 career: [
 {
 message:"Promotions aren't luck. Keep working your job each week and your promotion progress fills - the next level is just persistence.",
 hint: "Work fills promotion progress",
 reward: "A higher salary",
 action: "Work your job in the Work tab"},
 {
 message:"The best-paid careers are gated behind degrees. Every course you finish opens new listings in the Work tab.",
 hint: "Education unlocks careers",
 reward: "Higher-paying roles",
 action: "Complete a course in the Education app"},
 {
 message:"Elite careers want proof you can lead. A business education in the Education app is what fast-tracks you there.",
 hint: "Business study unlocks elite careers",
 reward: "Advanced career access",
 action: "Study business in the Education app"},
 {
 message:"Running your own company builds the reputation top employers notice. Entrepreneurs get the calls others don't.",
 hint: "Entrepreneurship builds reputation",
 reward: "Reputation for elite careers",
 action: "Found a company in the Hustle app"},
 ],
 location: [
 {
 message:"The Travel app has destinations most players skip. Every trip you take lifts your happiness and broadens your horizons.",
 hint: "Travel boosts happiness",
 reward: "Happiness from new places",
 action: "Book a trip in the Travel app"},
 {
 message:"Feeling burnt out? A change of scenery is a real stat boost - don't let your passport gather dust.",
 hint: "New destinations lift your stats",
 reward: "+Happiness",
 action: "Travel somewhere new in the Travel app"},
 {
 message:"Happiness fuels everything else you do. When it dips, a well-timed getaway keeps the rest of your life running smooth.",
 hint: "Keep happiness topped up",
 reward: "Balanced stats",
 action: "Take a trip when happiness drops"},
 ],
 relationship: [
 {
 message:"Someone's been curious about you. Open the Contacts app and reach out before the moment passes.",
 hint: "A new connection is waiting",
 reward: "A new relationship",
 action: "Reach out in the Contacts app"},
 {
 message:"Thoughtful gifts strengthen bonds faster than words ever will. Match the gift to what the person actually values.",
 hint: "Gifts strengthen bonds",
 reward: "Faster relationship growth",
 action: "Give gifts to people you're close to"},
 {
 message:"Relationships fade if you neglect them. Regular contact keeps the people who matter close.",
 hint: "Nurture relationships each week",
 reward: "Slower relationship decay",
 action: "Stay in touch in the Contacts app"},
 ],
 item: [
 {
 message:"The Dark Web app trades in things no normal store carries. It's risky, but the inventory is genuinely one of a kind.",
 hint: "The dark web has rare items",
 reward: "Unique gear",
 action: "Browse the Dark Web app carefully"},
 {
 message:"Vehicles are assets, not just rides. Buy smart in the vehicle shop and your garage holds real value.",
 hint: "Vehicles hold value",
 reward: "Asset value",
 action: "Buy a vehicle you can afford"},
 {
 message:"A pet is more than company - caring for one lifts your happiness every week. Adopt when you're ready.",
 hint: "Pets boost happiness weekly",
 reward: "Weekly happiness",
 action: "Adopt a pet in the Pet app"},
 ],
 secret: [
 {
 message:"When the time comes, Prestige resets your life but keeps powerful legacy bonuses. The long game rewards those who let go.",
 hint: "Prestige keeps legacy bonuses",
 reward: "Legacy bonuses",
 action: "Explore Prestige when it unlocks"},
 {
 message:"There's a hidden skill tree in the crime system. Level up stealth, hacking, or lockpicking to unlock powerful perks.",
 hint: "Crime skills have talent trees",
 reward: "Crime perks",
 action: "Level crime skills in the Work tab"},
 {
 message:"The Statistics app tracks everything you do. Some achievements pay out real bonuses the moment you claim them.",
 hint: "Achievements pay out on claim",
 reward: "Achievement bonuses",
 action: "Claim achievements in the Statistics app"},
 ],
 quest: [
 {
 message:"Here's a real goal: become a millionaire before you turn 30. Stack income, invest, and watch your net worth climb.",
 hint: "An early-wealth milestone",
 reward: "Bragging rights",
 action: "Grow your net worth early"},
 {
 message:"Try to visit every country in a single lifetime. Few manage it - and the journey itself keeps your happiness high.",
 hint: "A world-traveler goal",
 reward: "Happiness along the way",
 action: "Keep exploring the Travel app"},
 {
 message:"The ultimate challenge: push every stat to 100 and hold it there. Balance is the hardest game of all.",
 hint: "A perfect-stats goal",
 reward: "True mastery",
 action: "Balance health, happiness, energy & fitness"},
 ],
};

interface DMSystemProps {
 onBack: () => void;
 /**
  * Hosted inside another app's chrome (Pulse). The host already draws a header
  * with its own back control, so the list's "Messages" header is not drawn:
  * two stacked headers with two back arrows was APP-6.
  */
 embedded?: boolean;
}

/** The placeholder preview every pre-fix inbox was seeded with. */
const LEGACY_PREVIEW = 'New message...';

/**
 * The clue template a contact sends. A function of the LIFE and the sender
 * (APP-22): it used to be `Math.random()` at generation time and AGAIN when
 * the thread was first built, so the preview and the thread could disagree,
 * and the same save opened twice before the first persist got different tips.
 */
export function dmTemplateIndex(lifeKey: string, senderHandle: string, count: number): number {
 if (count <= 1) return 0;
 return fnv1a32(`dm:${lifeKey}:${senderHandle}`) % count;
}

/** The first sentence of a message, for the inbox preview. */
export function dmPreviewText(text: string): string {
 const t = text.trim();
 const m = t.match(/^.*?[.?!](\s|$)/);
 return (m ? m[0] : t).trim();
}

/** What the inbox row shows under the sender: the latest real message. */
export function dmConversationPreview(conversation: DMConversation): string {
 const thread = conversation.messages ?? [];
 const last = thread[thread.length - 1];
 if (last?.content) return dmPreviewText(last.content);
 if (conversation.lastMessage && conversation.lastMessage !== LEGACY_PREVIEW) return conversation.lastMessage;
 const type = conversation.clueType || 'secret';
 const templates = CLUE_TEMPLATES[type];
 const byHint = templates.find((t) => t.hint === conversation.clueData?.hint);
 return dmPreviewText((byHint ?? templates[0]).message);
}

export default function DMSystem({ onBack, embedded = false }: DMSystemProps) {
 const { gameState, setGameState, saveGame } = useGame();
 // Auto-cleaned timers so the delayed NPC reply can't setState after the DM closes.
 const timers = useTimerManager();
 const [selectedConversation, setSelectedConversation] = useState<DMConversation | null>(null);
 const [conversations, setConversations] = useState<DMConversation[]>([]);
 const [messages, setMessages] = useState<DMMessage[]>([]);
 const [messageInput, setMessageInput] = useState('');
 const [searchQuery, setSearchQuery] = useState('');
 const [showClueModal, setShowClueModal] = useState(false);
 const [currentClue, setCurrentClue] = useState<{ type: ClueType; data: ClueData; rewardCash: number; claimed: boolean } | null>(null);
 const [revealedClues, setRevealedClues] = useState<string[]>([]);
 // Same-frame double-press latch for the one-time clue payout (econ-5). React
 // state cannot serve as this gate: both presses in a frame read the same
 // pre-update value.
 const grantedCluesRef = useRef<Set<string>>(new Set());
 const lifeKey = `${gameState.lineageId ?? ''}:${gameState.generationNumber ?? 1}`;
 // Android back closes an open conversation before it leaves the DMs (APP-2).
 useAppBack(selectedConversation != null, () => setSelectedConversation(null));

 // Initialize conversations from game state.
 // The inbox is generated ONCE, persisted, and read back from game state on
 // every later mount. We only ever TOP UP (append) when there are too few -
 // never regenerate or replace - so senders/badges stay stable.
 useEffect(() => {
 const savedConversations = gameState.dmConversations || [];
 const savedRevealedClues = gameState.revealedDMClues || [];

 if (savedConversations.length < 3) {
 const newConversations = generateNewConversations(3 - savedConversations.length, savedConversations);
 if (newConversations.length > 0) {
 const merged = [...savedConversations, ...newConversations];
 setConversations(merged);
 // Persist the freshly generated inbox so it survives remounts.
 setGameState(prev => ({ ...prev, dmConversations: merged }));
 saveGame();
 } else {
 setConversations(savedConversations);
 }
 } else {
 setConversations(savedConversations);
 }

 setRevealedClues(savedRevealedClues);
 // revealedDMClues is intentionally NOT a dependency: revealing a clue must
 // not re-run this effect (doing so is what used to scramble the inbox).
 // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [gameState.dmConversations]);

 // Generate new mysterious conversations. Ids are derived from the sender
 // handle so they are STABLE across remounts - this keeps persisted clue-reveal
 // flags and message threads matched to their conversation. `existing` is the
 // set we exclude (and never discard) so top-ups append rather than replace.
 const generateNewConversations = useCallback((count: number, existing: DMConversation[]): DMConversation[] => {
 const availableContacts = MYSTERIOUS_CONTACTS.filter(
 c => !existing.find(conv => conv.senderHandle === c.senderHandle)
 );

 return availableContacts.slice(0, count).map((contact) => {
 const clueType = contact.clueType ||'secret';
 const templates = CLUE_TEMPLATES[clueType];
 const template = templates[dmTemplateIndex(lifeKey, contact.senderHandle, templates.length)];

 return {
 id: `dm_${contact.senderHandle}`,
...contact,
 lastMessage: dmPreviewText(template.message),
 // Kept for message ordering only; no screen prints a wall-clock time in
 // this week-based game any more (APP-6).
 timestamp: Date.now(),
 unreadCount: 1,
 isPinned: false,
 clueData: {
 hint: template.hint,
 reward: template.reward,
 action: template.action,
 },
 };
 });
 }, [lifeKey]);

 // Generate messages for a conversation. Prefer the PERSISTED thread so the
 // player's sent replies + the NPC auto-replies survive closing/reopening;
 // fall back to the generated intro template only when nothing is stored yet.
 const generateMessagesForConversation = useCallback((conversation: DMConversation): DMMessage[] => {
 if (conversation.messages && conversation.messages.length > 0) {
 return conversation.messages;
 }
 const clueType = conversation.clueType || 'secret';
 const templates = CLUE_TEMPLATES[clueType];
 // The template the inbox already promised (its hint is stored on the
 // conversation), else the life-seeded pick - never a fresh random one.
 const template =
 templates.find((t) => t.hint === conversation.clueData?.hint) ??
 templates[dmTemplateIndex(lifeKey, conversation.senderHandle, templates.length)];
 
 return [
 {
 id: `msg_${conversation.id}_1`,
 senderId: conversation.senderHandle,
 content: "Hey there...",
 timestamp: conversation.timestamp - 60000,
 isPlayer: false,
 hasClue: false,
 clueRevealed: false,
 },
 {
 id: `msg_${conversation.id}_2`,
 senderId: conversation.senderHandle,
 content: "I've been watching your progress. You seem like someone who can handle... sensitive information.",
 timestamp: conversation.timestamp - 30000,
 isPlayer: false,
 hasClue: false,
 clueRevealed: false,
 },
 {
 id: `msg_${conversation.id}_3`,
 senderId: conversation.senderHandle,
 content: template.message,
 timestamp: conversation.timestamp,
 isPlayer: false,
 hasClue: true,
 clueRevealed: revealedClues.includes(`${conversation.id}_clue`),
 clueType: clueType,
 clueData: {
 hint: template.hint,
 reward: template.reward,
 action: template.action,
 },
 },
 ];
 }, [revealedClues, lifeKey]);

 // Handle opening a conversation
 const handleOpenConversation = useCallback((conversation: DMConversation) => {
 setSelectedConversation(conversation);
 const msgs = generateMessagesForConversation(conversation);
 setMessages(msgs);

 // Mark as read AND seed the persisted thread (unreadCount + messages) into
 // game state, so both the cleared badge and the thread survive a remount.
 setConversations(prev => prev.map(c =>
 c.id === conversation.id ? {...c, unreadCount: 0, messages: msgs }: c
 ));
 setGameState(prev => ({
...prev,
 dmConversations: (prev.dmConversations || []).map(c =>
 c.id === conversation.id ? {...c, unreadCount: 0, messages: msgs }: c
 ),
 }));
 saveGame();
 }, [generateMessagesForConversation, setGameState, saveGame]);

 // Handle revealing a clue
 const handleRevealClue = useCallback((message: DMMessage) => {
 if (!message.hasClue ||!message.clueType ||!message.clueData) return;

 const clueId = `${selectedConversation?.id}_clue`;
 const firstReveal = !revealedClues.includes(clueId);
 const rewardCash = CLUE_REWARD_CASH[message.clueType] ?? 0;

 if (firstReveal && !grantedCluesRef.current.has(clueId)) {
 // Synchronous latch: `firstReveal` is derived from React state, so two
 // presses in the same frame both read it as true. This closes before any
 // state is touched. 2026-07-28 audit econ-5.
 grantedCluesRef.current.add(clueId);
 setRevealedClues(prev => (prev.includes(clueId) ? prev: [...prev, clueId]));

 // Gate and grant in ONE updater, keyed on the PERSISTED flag. It used to be
 // two dispatches - a flag write, then a separate updateMoney - so the gate
 // was component state while the payout was its own transaction, and the
 // money could land twice for one reveal. Now the persisted list is both the
 // gate and the record, re-checked against `prev` inside the updater, and the
 // credit rides the canonical applyMoneyDelta path (ceiling + NaN guards,
 // daily-summary tracking).
 setGameState(prev => {
 if ((prev.revealedDMClues || []).includes(clueId)) return prev;
 const credit = rewardCash > 0
? applyMoneyDelta(prev, rewardCash, `Acted on a tip from ${selectedConversation?.senderName ?? 'a mysterious contact'}`)
: {};
 if (rewardCash > 0 && !credit) return prev; // money guard rejected it
 return {
...prev,
...credit,
 revealedDMClues: [...(prev.revealedDMClues || []), clueId],
 };
 });
 // Persist the granted money AND the reveal flag; saveGame waits for the pending commit itself (waitForPendingCommit).
 void saveGame();
 }

 setCurrentClue({
 type: message.clueType,
 data: message.clueData,
 rewardCash,
 claimed: !firstReveal,
 });
 setShowClueModal(true);

 // Update message as revealed - locally AND in the persisted thread so the
 // "Clue Revealed" state sticks after the DM is closed and reopened.
 setMessages(prev => prev.map(m =>
 m.id === message.id ? {...m, clueRevealed: true }: m
 ));
 const revealedConvId = selectedConversation?.id;
 if (revealedConvId) {
 setGameState(prev => ({
...prev,
 dmConversations: (prev.dmConversations || []).map(c =>
 c.id === revealedConvId
 ? {...c, messages: (c.messages || []).map(m => m.id === message.id ? {...m, clueRevealed: true }: m) }
 : c
 ),
 }));
 // On first reveal the deferred save above captures this too; only re-views
 // need a save here (the message-revealed flag is already persisted anyway).
 if (!firstReveal) saveGame();
 }
 }, [selectedConversation, revealedClues, setGameState, saveGame]);

 // Persist a message into a conversation's stored thread (game state) so the
 // full exchange is durable - this is what stops sent replies from vanishing.
 const persistMessageToConversation = useCallback((conversationId: string, message: DMMessage) => {
 setConversations(prev => prev.map(c =>
 c.id === conversationId ? {...c, messages: [...(c.messages || []), message] }: c
 ));
 setGameState(prev => ({
...prev,
 dmConversations: (prev.dmConversations || []).map(c =>
 c.id === conversationId ? {...c, messages: [...(c.messages || []), message] }: c
 ),
 }));
 saveGame();
 }, [setGameState, saveGame]);

 // Handle sending a reply
 const handleSendMessage = useCallback(() => {
 if (!messageInput.trim() ||!selectedConversation) return;

 const conversationId = selectedConversation.id;
 const newMessage: DMMessage = {
 id: `msg_${Date.now()}`,
 senderId: 'player',
 content: messageInput.trim(),
 timestamp: Date.now(),
 isPlayer: true,
 hasClue: false,
 clueRevealed: false,
 };

 setMessages(prev => [...prev, newMessage]);
 setMessageInput('');
 persistMessageToConversation(conversationId, newMessage);

 // Generate a response after a short delay
 timers.setTimeout(() => {
 const responses = [
 "Interesting...",
 "I see you understand. Good luck!",
 "Use this information wisely.",
 "There's more where that came from... stay tuned.",
 "The path to success is paved with secrets.",
 "You're smarter than I thought!",
 ];
 
 const responseMessage: DMMessage = {
 id: `msg_${Date.now()}_response`,
 senderId: selectedConversation.senderHandle,
 content: responses[Math.floor(Math.random() * responses.length)],
 timestamp: Date.now(),
 isPlayer: false,
 hasClue: false,
 clueRevealed: false,
 };
 
 setMessages(prev => [...prev, responseMessage]);
 persistMessageToConversation(conversationId, responseMessage);
 }, 1500);
 }, [messageInput, selectedConversation, persistMessageToConversation]);

 // Get clue type icon and color
 const getClueTypeInfo = (type: ClueType) => {
 switch (type) {
 case 'money':
 return { icon: DollarSign, color: accent.success, label: 'Money Tip'};
 case'career':
 return { icon: Briefcase, color: colors.palette.info, label: 'Career Hint'};
 case'location':
 return { icon: MapPin, color: '#8B5CF6', label: 'Location Secret'};
 case'relationship':
 return { icon: Heart, color: '#EC4899', label: 'Relationship Advice'};
 case'item':
 return { icon: Gift, color: accent.warning, label: 'Item Discovery'};
 case'secret':
 return { icon: Lock, color: '#6366F1', label: 'Hidden Secret'};
 case'quest':
 return { icon: Star, color: '#EAB308', label: 'Quest'};
 default:
 return { icon: MessageCircle, color:uiPalette.muted, label: 'Message'};
 }
 };

 // Filter conversations by search
 const filteredConversations = useMemo(() => {
 if (!searchQuery) return conversations;
 return conversations.filter(c => 
 c.senderName.toLowerCase().includes(searchQuery.toLowerCase()) ||
 c.senderHandle.toLowerCase().includes(searchQuery.toLowerCase())
 );
 }, [conversations, searchQuery]);

 // Total unread count
 const totalUnread = useMemo(() => 
 conversations.reduce((sum, c) => sum + c.unreadCount, 0),
 [conversations]);

 // Render conversation list
 const renderConversationList = () => (
 <View style={styles.conversationList}>
 {/* Header (the host draws its own when embedded) */}
 {!embedded && (
 <View style={styles.header}>
 <Pressable
 onPress={onBack}
 style={({ pressed }) => [styles.backButton, pressed && { opacity: PRESSED_OPACITY }]}
 accessibilityRole="button"
 accessibilityLabel="Back"
 >
 <ArrowLeft size={scale(24)} color={uiPalette.paper} />
 </Pressable>
 <Text style={styles.headerTitle}>Messages</Text>
 {totalUnread > 0 && (
 <View style={styles.unreadBadge}>
 <Text style={styles.unreadBadgeText}>{totalUnread}</Text>
 </View>
 )}
 </View>
 )}

 {/* Search */}
 <View style={styles.searchContainer}>
 <Search size={scale(18)} color={uiPalette.muted} />
 <TextInput accessibilityLabel="Search messages"
 style={styles.searchInput}
 placeholder="Search messages..."
 placeholderTextColor={uiPalette.muted}
 value={searchQuery}
 onChangeText={setSearchQuery}
 />
 </View>

 {/* Conversations */}
 <ScrollView style={styles.conversationsScroll} showsVerticalScrollIndicator={false}>
 {filteredConversations.length === 0 ? (
 <View style={styles.emptyState}>
 <Mail size={scale(48)} color={uiPalette.muted} />
 <Text style={styles.emptyStateText}>No messages yet</Text>
 <Text style={styles.emptyStateSubtext}>
 Mysterious contacts will reach out with tips and secrets...
 </Text>
 </View>
 ): (
 filteredConversations.map(conversation => {
 const clueInfo = conversation.clueType ? getClueTypeInfo(conversation.clueType): null;
 const ClueIcon = clueInfo?.icon;
 
 return (
 <Pressable
 key={conversation.id}
 style={({ pressed }) => [styles.conversationItem, pressed && { opacity: PRESSED_OPACITY }]}
 onPress={() => handleOpenConversation(conversation)}
 >
 {/* Avatar */}
 <View style={[
 styles.avatar,
 conversation.isMysterious && styles.avatarMysterious,
 ]}>
 {/* A generated face seeded from the handle, the way Pulse authors
 get one; `senderAvatar` is '' for every contact (APP-6). */}
 <CharacterAvatar seed={conversation.senderHandle} age={35} size={scale(46)} />
 {conversation.isMysterious && (
 <View style={styles.mysteriousBadge}>
 <Sparkles size={10} color="#FFD700" />
 </View>
 )}
 </View>

 {/* Content */}
 <View style={styles.conversationContent}>
 <View style={styles.conversationHeader}>
 <Text style={styles.conversationName}>
 {conversation.senderName}
 </Text>
 {conversation.isVerified && (
 <CheckCircle size={14} color="#3B82F6" />
 )}
 {clueInfo && ClueIcon && (
 <View style={[styles.clueTypeBadge, { backgroundColor:withAlpha(clueInfo.color, 0.13)}]}>
 <ClueIcon size={12} color={clueInfo.color} />
 </View>
 )}
 </View>
 <Text style={styles.conversationHandle}>@{conversation.senderHandle}</Text>
 <Text style={styles.conversationPreview} numberOfLines={1}>
 {dmConversationPreview(conversation)}
 </Text>
 </View>

 {/* Right side */}
 <View style={styles.conversationMeta}>
 {conversation.unreadCount > 0 && (
 <View style={styles.unreadDot}>
 <Text style={styles.unreadDotText}>{conversation.unreadCount}</Text>
 </View>
 )}
 </View>
 </Pressable>
 );
 })
 )}
 </ScrollView>
 </View>
 );

 // Render message thread
 const renderMessageThread = () => {
 if (!selectedConversation) return null;

 return (
 // The reply box sits at the bottom of the thread; without this the iOS
 // keyboard covered it and the Send button (CMP-8). Same pattern as the
 // Pulse post composer (PostDetailScreen).
 <KeyboardAvoidingView
 style={styles.messageThread}
 behavior={Platform.OS === 'ios' ? 'padding' : undefined}
 keyboardVerticalOffset={Platform.OS === 'ios' ? 24 : 0}
 >
 {/* Thread Header */}
 <View style={styles.threadHeader}>
 <Pressable
 onPress={() => setSelectedConversation(null)}
 style={({ pressed }) => [styles.backButton, pressed && { opacity: PRESSED_OPACITY }]}
 accessibilityRole="button"
 accessibilityLabel="Back to messages"
 >
 <ArrowLeft size={scale(24)} color={uiPalette.paper} />
 </Pressable>
 <View style={styles.threadHeaderInfo}>
 <Text style={styles.threadHeaderName}>{selectedConversation.senderName}</Text>
 <Text style={styles.threadHeaderHandle}>@{selectedConversation.senderHandle}</Text>
 </View>
 {selectedConversation.isMysterious && (
 <View style={styles.mysteriousTag}>
 <Sparkles size={14} color="#FFD700" />
 <Text style={styles.mysteriousTagText}>Mysterious</Text>
 </View>
 )}
 </View>

 {/* Messages */}
 <ScrollView 
 style={styles.messagesScroll}
 contentContainerStyle={styles.messagesContent}
 showsVerticalScrollIndicator={false}
 >
 {messages.map(message => (
 <View
 key={message.id}
 style={[
 styles.messageBubble,
 message.isPlayer ? styles.playerMessage: styles.otherMessage,
 ]}
 >
 <Text style={[
 styles.messageText,
 message.isPlayer && styles.playerMessageText,
 ]}>
 {message.content}
 </Text>
 
 {/* Clue button */}
 {message.hasClue &&!message.clueRevealed && (
 <Pressable
 style={({ pressed }) => [styles.revealClueButton, pressed && { opacity: PRESSED_OPACITY }]}
 onPress={() => handleRevealClue(message)}
 >
 <View style={styles.revealClueButtonGradient}>
 <Eye size={14} color={uiPalette.white}/>
 <Text style={styles.revealClueButtonText}>Reveal clue</Text>
 </View>
 </Pressable>
 )}
 
 {/* Revealed clue badge */}
 {message.hasClue && message.clueRevealed && (
 <Pressable
 style={({ pressed }) => [styles.clueRevealedBadge, pressed && { opacity: PRESSED_OPACITY }]}
 onPress={() => handleRevealClue(message)}
 >
 <CheckCircle size={12} color="#10B981" />
 <Text style={styles.clueRevealedText}>Clue Revealed - Tap to view</Text>
 </Pressable>
 )}
 
 </View>
 ))}
 </ScrollView>

 {/* Input */}
 <View style={styles.inputContainer}>
 <TextInput accessibilityLabel="Reply"
 style={styles.messageInput}
 placeholder="Reply..."
 placeholderTextColor={uiPalette.muted}
 value={messageInput}
 onChangeText={setMessageInput}
 multiline
 />
 <Pressable
 style={({ pressed }) => [styles.sendButton,!messageInput.trim() && styles.sendButtonDisabled, pressed && { opacity: PRESSED_OPACITY }]}
 onPress={handleSendMessage}
 disabled={!messageInput.trim()}
 accessibilityRole="button"
 accessibilityLabel="Send message"
 accessibilityState={{ disabled: !messageInput.trim() }}
 >
 <Send size={scale(20)} color={messageInput.trim() ?colors.palette.info: uiPalette.muted} />
 </Pressable>
 </View>
 </KeyboardAvoidingView>
 );
 };

 // Render clue modal
 const renderClueModal = () => {
 if (!currentClue) return null;

 const clueInfo = getClueTypeInfo(currentClue.type);
 const ClueIcon = clueInfo.icon;

 return (
 <Modal
 visible={showClueModal}
 transparent
 animationType="fade"onRequestClose={() => setShowClueModal(false)}
 >
 <View style={styles.modalOverlay}>
 <View style={styles.clueModal}>
 <View style={styles.clueModalGradient}>
 {/* Header */}
 <View style={styles.clueModalHeader}>
 <View style={[styles.clueModalIcon, { backgroundColor: withAlpha(clueInfo.color, 0.19)}]}>
 <ClueIcon size={32} color={clueInfo.color} />
 </View>
 <Text style={styles.clueModalType}>{clueInfo.label}</Text>
 </View>

 {/* Content */}
 <View style={styles.clueModalContent}>
 <Text style={styles.clueModalHint}>{currentClue.data.hint}</Text>
 
 {currentClue.rewardCash > 0 && (
 <View style={styles.clueRewardSection}>
 <Text style={styles.clueRewardLabel}>
 {currentClue.claimed ? 'Reward (already claimed):' : 'Reward added to your balance:'}
 </Text>
 <Text style={styles.clueRewardValue}> +${currentClue.rewardCash.toLocaleString('en-US')}</Text>
 </View>
 )}
 
 {currentClue.data.action && (
 <View style={styles.clueActionSection}>
 <Text style={styles.clueActionLabel}>What to do:</Text>
 <Text style={styles.clueActionValue}>{currentClue.data.action}</Text>
 </View>
 )}
 </View>

 {/* Footer */}
 <Pressable
 style={({ pressed }) => [styles.clueModalButton, pressed && { opacity: PRESSED_OPACITY }]}
 onPress={() => setShowClueModal(false)}
 >
 <Text style={styles.clueModalButtonText}>Close</Text>
 </Pressable>
 </View>
 </View>
 </View>
 </Modal>
 );
 };

 return (
 <View style={styles.container}>
 {selectedConversation ? renderMessageThread(): renderConversationList()}
 {renderClueModal()}
 </View>
 );
}

// Format timestamp helper
const styles = StyleSheet.create({
 container: {
 flex: 1,
 backgroundColor: uiPalette.navy,
 },
 
 // Conversation List styles
 conversationList: {
 flex: 1,
 },
 header: {
 flexDirection: 'row',
 alignItems: 'center',
 paddingHorizontal: scale(16),
 paddingTop: scale(16),
 paddingBottom: scale(12),
 borderBottomWidth: 1,
 borderBottomColor: uiPalette.slate,
 },
 // A11Y-10: 40 pt -> the 44 pt minimum.
 backButton: {
 padding: scale(8),
 marginRight: scale(8),
 minWidth: scale(44),
 minHeight: scale(44),
 alignItems: 'center',
 justifyContent: 'center',
 },
 headerTitle: {
 flex: 1,
 fontSize: fontScale(20),
 fontWeight: typography.weight.bold,
 color: uiPalette.paper,
 },
 unreadBadge: {
 backgroundColor: colors.palette.info,
 borderRadius: scale(12),
 paddingHorizontal: scale(8),
 paddingVertical: scale(2),
 },
 unreadBadgeText: {
 color: uiPalette.white,
 fontSize: fontScale(12),
 fontWeight: typography.weight.bold,
 },
 searchContainer: {
 flexDirection: 'row',
 alignItems: 'center',
 backgroundColor: uiPalette.surface,
 borderRadius: scale(20),
 margin: scale(16),
 paddingHorizontal: scale(16),
 paddingVertical: scale(10),
 },
 searchInput: {
 flex: 1,
 color: uiPalette.paper,
 fontSize: fontScale(14),
 marginLeft: scale(10),
 },
 conversationsScroll: {
 flex: 1,
 },
 conversationItem: {
 flexDirection: 'row',
 alignItems: 'center',
 padding: scale(16),
 borderBottomWidth: 1,
 borderBottomColor: uiPalette.slate,
 },
 avatar: {
 width: scale(50),
 height: scale(50),
 borderRadius: scale(25),
 backgroundColor: uiPalette.slate,
 alignItems: 'center',
 justifyContent: 'center',
 position: 'relative',
 },
 avatarMysterious: {
 backgroundColor: '#1E1E2E',
 borderWidth: 2,
 borderColor: '#8B5CF6',
 },
 mysteriousBadge: {
 position: 'absolute',
 bottom: -2,
 right: -2,
 backgroundColor: '#1E1E2E',
 borderRadius: scale(8),
 padding: scale(2),
 },
 conversationContent: {
 flex: 1,
 marginLeft: scale(12),
 },
 conversationHeader: {
 flexDirection: 'row',
 alignItems: 'center',
 gap: scale(4),
 },
 conversationName: {
 fontSize: fontScale(15),
 fontWeight: '600',
 color: uiPalette.paper,
 },
 conversationHandle: {
 fontSize: fontScale(13),
 color: uiPalette.muted,
 marginTop: scale(2),
 },
 conversationPreview: {
 fontSize: fontScale(13),
 color: uiPalette.muted,
 marginTop: scale(4),
 },
 clueTypeBadge: {
 paddingHorizontal: scale(6),
 paddingVertical: scale(2),
 borderRadius: scale(8),
 marginLeft: scale(4),
 },
 conversationMeta: {
 alignItems: 'flex-end',
 },
 unreadDot: {
 backgroundColor: colors.palette.info,
 borderRadius: scale(10),
 width: scale(20),
 height: scale(20),
 alignItems: 'center',
 justifyContent: 'center',
 marginTop: scale(6),
 },
 unreadDotText: {
 color: uiPalette.white,
 fontSize: fontScale(11),
 fontWeight: typography.weight.bold,
 },
 emptyState: {
 alignItems: 'flex-start',
 justifyContent: 'center',
 padding: scale(24),
 },
 emptyStateText: {
 fontSize: fontScale(18),
 fontWeight: '600',
 color: uiPalette.paper,
 marginTop: scale(16),
 },
 emptyStateSubtext: {
 fontSize: fontScale(14),
 color: uiPalette.muted,
 marginTop: scale(8),
 },

 // Message Thread styles
 messageThread: {
 flex: 1,
 },
 threadHeader: {
 flexDirection: 'row',
 alignItems: 'center',
 paddingHorizontal: scale(16),
 paddingTop: scale(16),
 paddingBottom: scale(12),
 borderBottomWidth: 1,
 borderBottomColor: uiPalette.slate,
 },
 threadHeaderInfo: {
 flex: 1,
 },
 threadHeaderName: {
 fontSize: fontScale(16),
 fontWeight: typography.weight.bold,
 color: uiPalette.paper,
 },
 threadHeaderHandle: {
 fontSize: fontScale(13),
 color: uiPalette.muted,
 },
 mysteriousTag: {
 flexDirection: 'row',
 alignItems: 'center',
 backgroundColor: '#1E1E2E',
 paddingHorizontal: scale(10),
 paddingVertical: scale(4),
 borderRadius: scale(12),
 borderWidth: 1,
 borderColor: '#8B5CF6',
 },
 mysteriousTagText: {
 fontSize: fontScale(11),
 color: '#A78BFA',
 fontWeight: '600',
 marginLeft: scale(4),
 },
 messagesScroll: {
 flex: 1,
 },
 messagesContent: {
 padding: scale(16),
 },
 messageBubble: {
 maxWidth: '80%',
 padding: scale(12),
 borderRadius: scale(16),
 marginBottom: scale(12),
 },
 otherMessage: {
 backgroundColor: uiPalette.slate,
 alignSelf: 'flex-start',
 borderBottomLeftRadius: scale(4),
 ...getPlatformShadows(3, 0.18, 2, 6),
 },
 playerMessage: {
 backgroundColor: colors.palette.info,
 alignSelf: 'flex-end',
 borderBottomRightRadius: scale(4),
 ...getPlatformShadows(3, 0.28, 2, 6),
 },
 messageText: {
 fontSize: fontScale(14),
 color: uiPalette.paper,
 lineHeight: fontScale(20),
 },
 playerMessageText: {
 color: uiPalette.white,
 },
 revealClueButton: {
 marginTop: scale(10),
 borderRadius: scale(8),
 overflow: 'hidden',
 },
 revealClueButtonGradient: {
 backgroundColor: accent.fill,
 flexDirection: 'row',
 alignItems: 'center',
 justifyContent: 'center',
 paddingVertical: scale(8),
 paddingHorizontal: scale(12),
 },
 revealClueButtonText: {
 color: uiPalette.white,
 fontSize: fontScale(12),
 fontWeight: '600',
 marginLeft: scale(6),
 },
 clueRevealedBadge: {
 flexDirection: 'row',
 alignItems: 'center',
 backgroundColor: withAlpha(accent.success, 0.2),
 paddingVertical: scale(6),
 paddingHorizontal: scale(10),
 borderRadius: scale(8),
 marginTop: scale(10),
 },
 clueRevealedText: {
 color: accent.success,
 fontSize: fontScale(11),
 marginLeft: scale(6),
 },
 inputContainer: {
 flexDirection: 'row',
 alignItems: 'center',
 padding: scale(12),
 borderTopWidth: 1,
 borderTopColor: uiPalette.slate,
 backgroundColor: uiPalette.navy,
 ...getPlatformShadows(8, 0.3, -4, 16),
 },
 messageInput: {
 flex: 1,
 backgroundColor: uiPalette.surface,
 borderRadius: scale(20),
 paddingHorizontal: scale(16),
 paddingVertical: scale(10),
 color: uiPalette.paper,
 fontSize: fontScale(14),
 maxHeight: scale(100),
 },
 sendButton: {
 padding: scale(10),
 marginLeft: scale(8),
 minWidth: scale(44),
 minHeight: scale(44),
 alignItems: 'center',
 justifyContent: 'center',
 },
 sendButtonDisabled: {
 opacity: 0.5,
 },

 // Clue Modal styles
 modalOverlay: {
 flex: 1,
 backgroundColor: withAlpha(colors.palette.black, 0.8),
 justifyContent: 'center',
 alignItems: 'center',
 padding: scale(20),
 },
 clueModal: {
 width: '100%',
 maxWidth: scale(360),
 borderRadius: scale(20),
 overflow: 'hidden',
 },
 clueModalGradient: {
 backgroundColor: uiPalette.surface,
 padding: scale(24),
 },
 clueModalHeader: {
 alignItems: 'flex-start',
 marginBottom: scale(20),
 },
 clueModalIcon: {
 width: scale(64),
 height: scale(64),
 borderRadius: scale(32),
 alignItems: 'center',
 justifyContent: 'center',
 marginBottom: scale(12),
 },
 clueModalType: {
 fontSize: fontScale(18),
 fontWeight: typography.weight.bold,
 color: uiPalette.paper,
 },
 clueModalContent: {
 backgroundColor: withAlpha(colors.palette.black, 0.3),
 borderRadius: scale(12),
 padding: scale(16),
 marginBottom: scale(20),
 },
 clueModalHint: {
 fontSize: fontScale(16),
 color: uiPalette.paper,
 fontWeight: '600',
 marginBottom: scale(16),
 },
 clueRewardSection: {
 marginBottom: scale(12),
 },
 clueRewardLabel: {
 fontSize: fontScale(12),
 color: uiPalette.muted,
 marginBottom: scale(4),
 },
 clueRewardValue: {
 fontSize: fontScale(14),
 color: accent.success,
 fontWeight: '600',
 },
 clueActionSection: {},
 clueActionLabel: {
 fontSize: fontScale(12),
 color: uiPalette.muted,
 marginBottom: scale(4),
 },
 clueActionValue: {
 fontSize: fontScale(14),
 color: uiPalette.blue,
 fontWeight: '600',
 },
 clueModalButton: {
 backgroundColor: colors.palette.info,
 borderRadius: scale(10),
 paddingVertical: scale(12),
 alignItems: 'center',
 },
 clueModalButtonText: {
 color: uiPalette.white,
 fontSize: fontScale(16),
 fontWeight: typography.weight.bold,
 },
});


