import { uiPalette } from '@/lib/config/theme';
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Platform, Modal, View, Text, StyleSheet, TouchableOpacity, Animated, ScrollView } from 'react-native';
import { Crown, X, Sparkles, RotateCcw, Users, Award, Calendar, DollarSign, Check, BookOpen } from 'lucide-react-native';
import LifeStoryModal from './LifeStoryModal';
import { useGame } from '@/contexts/game';
import { calculatePrestigePoints } from '@/lib/prestige/prestigePoints';
import { getPrestigeThreshold } from '@/lib/prestige/prestigeTypes';
import { getBonusById } from '@/lib/prestige/prestigeBonuses';
import { prestigePregnancyBlock } from '@/lib/prestige/prestigeExecution';
import { prestigeNetWorth, inheritedFamilyBusinessIds } from '@/lib/prestige/prestigeNetWorth';
import { childParentSources } from '@/lib/avatar/family';
import CharacterAvatar from '@/components/avatar/CharacterAvatar';
import ConfettiBurst from '@/components/ui/ConfettiBurst';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useAmbientActive } from '@/hooks/useAmbientActive';
import { haptic } from '@/utils/haptics';
import { beginCelebration, endCelebration } from '@/utils/celebrationGate';
import { responsiveBorderRadius, responsiveSpacing, responsiveFontSize, fontScale, scale } from '@/utils/scaling';

import { formatMoney } from '@/utils/moneyFormatting';
import { gameAlert } from '@/utils/gameAlert';
import { tier1Title, tier1Value, tier2 } from '@/lib/config/hierarchy';
import AlertHost from '@/components/ui/AlertHost';

interface PrestigeModalProps {
  visible: boolean;
  onClose: () => void;
}

function PrestigeModal({ visible, onClose }: PrestigeModalProps) {
  const { gameState, executePrestige, saveGame } = useGame();
  const [selectedPath, setSelectedPath] = useState<'reset' | 'child'>('reset');
  const [selectedChildId, setSelectedChildId] = useState<string | undefined>();
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [showLifeStory, setShowLifeStory] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [pendingSave, setPendingSave] = useState<{ points: number; level: number; heir: boolean } | null>(null);
  // The apex moment of the whole game. Values are CAPTURED at confirm time
  // because executePrestige resets the state this modal reads from.
  const [celebration, setCelebration] = useState<{
    points: number;
    level: number;
    heir: boolean;
  } | null>(null);
  const reducedMotion = useReducedMotion();
  const ambient = useAmbientActive();

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.9)).current;
  const glowAnim = useRef(new Animated.Value(0)).current;
  const shimmerAnim = useRef(new Animated.Value(0)).current;

  const prestigeData = gameState?.prestige;
  const children = gameState?.family?.children || [];
  // SOC-8: the model refuses to prestige while a partner is expecting (the
  // baby would be erased); the button says so instead of silently no-opping.
  // Not while a save retry is pending - the prestige has already happened.
  const pregnancyBlock = gameState ? prestigePregnancyBlock(gameState) : null;
  const confirmDisabled = saving || (!pendingSave && (
    !!pregnancyBlock || (selectedPath === 'child' && children.length > 0 && !selectedChildId)
  ));

  const hasInheritedBusiness = useMemo(
    () => !!gameState && visible && inheritedFamilyBusinessIds(gameState).length > 0,
    [gameState, visible],
  );

  // Only calculate net worth when modal is visible to prevent unnecessary calculations
  const currentNetWorth = useMemo(() => {
    if (!gameState || !visible) return 0;
    // LATE-1: the same figure executePrestige gates and scores on (inherited
    // family businesses left out), or the modal offers a prestige the model refuses.
    return prestigeNetWorth(gameState);
  }, [gameState, visible, gameState?.stats?.money, gameState?.bankSavings, gameState?.realEstate, gameState?.stocks]);

  const pointsBreakdown = useMemo(() => {
    if (!gameState || !visible) return null;
    return calculatePrestigePoints(
      gameState,
      currentNetWorth,
      prestigeData || { prestigeLevel: 0, prestigePoints: 0, totalPrestiges: 0, lifetimeStats: {
        totalMoneyEarned: 0,
        totalWeeksLived: 0,
        maxNetWorth: 0,
        achievementsUnlocked: 0,
        generationsCompleted: 0,
        totalChildren: 0,
        careersMaxed: 0,
        propertiesOwned: 0,
        companiesBuilt: 0,
      }, unlockedBonuses: [], prestigeHistory: [] },
      selectedPath
    );
  }, [visible, gameState, currentNetWorth, prestigeData?.prestigeLevel, prestigeData?.prestigePoints, prestigeData?.totalPrestiges, selectedPath]);

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 400,
          useNativeDriver: true,
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          tension: 80,
          friction: 10,
          useNativeDriver: true,
        }),
      ]).start();

      // Reduced motion: keep the entrance fade (state change information) but
      // skip the two infinite decoration loops entirely.
      if (reducedMotion) {
        glowAnim.setValue(0.5);
      }
    } else {
      fadeAnim.setValue(0);
      scaleAnim.setValue(0.9);
      glowAnim.setValue(0);
      shimmerAnim.setValue(0);
    }
  }, [visible, fadeAnim, scaleAnim, glowAnim, shimmerAnim, reducedMotion]);

  // The two decoration loops are ambient: apart from the entrance so a refocus
  // restarts them without replaying it, and stopped (at rest) whenever the
  // screen blurs, the app backgrounds or Reduce Motion is on.
  useEffect(() => {
    if (visible && ambient) {
      // Gentle glow animation (opacity - safe for native driver)
      const glow = Animated.loop(
        Animated.sequence([
          Animated.timing(glowAnim, {
            toValue: 1,
            duration: 3000,
            useNativeDriver: true,
          }),
          Animated.timing(glowAnim, {
            toValue: 0,
            duration: 3000,
            useNativeDriver: true,
          }),
        ])
      );
      glow.start();

      // Shimmer effect for prestige points
      const shimmer = Animated.loop(
        Animated.sequence([
          Animated.timing(shimmerAnim, {
            toValue: 1,
            duration: 2000,
            useNativeDriver: true,
          }),
          Animated.timing(shimmerAnim, {
            toValue: 0,
            duration: 2000,
            useNativeDriver: true,
          }),
        ])
      );
      shimmer.start();

      return () => {
        glow.stop();
        shimmer.stop();
        glowAnim.setValue(0);
        shimmerAnim.setValue(0);
      };
    }
    return;
  }, [visible, ambient, glowAnim, shimmerAnim]);

  // Hold the review prompt (and anything else that respects the gate) while
  // the celebration owns the screen - same contract as PromotionCelebrationModal.
  useEffect(() => {
    if (!celebration) return;
    beginCelebration();
    haptic.success();
    return () => endCelebration();
  }, [celebration]);

  // If the parent hides the modal while the celebration is up, the component
  // stays mounted returning null - the effect above would never clean up and
  // the celebration gate would stay held for the session. Clear it explicitly.
  useEffect(() => {
    if (!visible && celebration) setCelebration(null);
  }, [visible, celebration]);

  const handleConfirm = async () => {
    if (savingRef.current) return;
    if (pendingSave) {
      savingRef.current = true;
      setSaving(true);
      try {
        if (await saveGame(true)) {
          setCelebration(pendingSave);
          setPendingSave(null);
          setShowConfirmation(false);
        }
      } finally { savingRef.current = false; setSaving(false); }
      return;
    }
    if (selectedPath === 'child' && !selectedChildId && children.length > 0) {
      return;
    }

    const prestigeLevel = prestigeData?.prestigeLevel || 0;
    const threshold = getPrestigeThreshold(prestigeLevel);
    
    if (currentNetWorth < threshold) {
      // Exact dollars: thresholds past the first are not whole millions
      // ($12,500,000 at level 1), and `toFixed(0)` printed "$13M".
      gameAlert(
        'Cannot Prestige',
        `You need at least $${threshold.toLocaleString('en-US')} net worth to prestige.\n\nCurrent: $${Math.floor(currentNetWorth).toLocaleString('en-US')}\nRequired: $${threshold.toLocaleString('en-US')}`
      );
      return;
    }

    // Capture the celebration numbers BEFORE executing - the prestige resets
    // the very state they are derived from.
    const earnedPoints = pointsBreakdown?.total ?? 0;
    const newLevel = prestigeLevel + 1;
    const heir = selectedPath === 'child' && !!selectedChildId;

    savingRef.current = true;
    setSaving(true);
    try {
      const outcome = await executePrestige(selectedPath, selectedChildId);
      const result = { points: earnedPoints, level: newLevel, heir };
      if (outcome === 'saved') {
        setShowConfirmation(false);
        setCelebration(result);
      } else if (outcome === 'save-failed') {
        setPendingSave(result);
      }
    } finally { savingRef.current = false; setSaving(false); }
  };

  const handleCelebrationDone = () => {
    setCelebration(null);
    onClose();
  };

  const glowOpacity = glowAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.2, 0.4],
  });

  const shimmerTranslateX = shimmerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-100, 100],
  });

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={saving || pendingSave ? () => {} : celebration ? handleCelebrationDone : onClose}
    >
      <View style={styles.overlay}>
        <Animated.View
          style={[
            styles.container,
            {
              opacity: fadeAnim,
              transform: [{ scale: scaleAnim }],
            },
          ]}
        >
          {/* Main Content */}
          <View style={styles.content} pointerEvents={saving ? 'none' : 'auto'}>
            {/* Elegant Header */}
            <View style={styles.header}>
              <View style={styles.headerContent}>
                <Animated.View
                  style={[
                    styles.iconContainer,
                    {
                      opacity: glowOpacity,
                    },
                  ]}
                >
                  <Crown size={28} color="#FBBF24" />
                </Animated.View>
                <View style={styles.headerText}>
                  <Text style={styles.title}>Prestige Available</Text>
                  <Text style={styles.subtitle}>{formatMoney(currentNetWorth)} Net Worth</Text>
                  {hasInheritedBusiness && (
                    <Text style={styles.subtitle}>Inherited family businesses do not count.</Text>
                  )}
                </View>
              </View>
              <TouchableOpacity disabled={saving || !!pendingSave} onPress={onClose} style={styles.closeButton} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel="Close" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                <X size={20} color={uiPalette.muted} />
              </TouchableOpacity>
            </View>

            <ScrollView 
              style={styles.scrollView} 
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.scrollContent}
            >
            {pointsBreakdown == null ? null : !showConfirmation ? (
              <>
                {/* Prestige Points Card - Beautiful and Prominent */}
                <View style={styles.pointsCard}>
                  <View style={styles.pointsCardInner}>
                    <View style={styles.pointsHeader}>
                      <Sparkles size={20} color="#FBBF24" />
                      <Text style={styles.pointsTitle}>Prestige Points</Text>
                    </View>
                    <View style={styles.pointsValueContainer}>
                      <Animated.View
                        style={[
                          styles.shimmerOverlay,
                          {
                            transform: [{ translateX: shimmerTranslateX }],
                            opacity: shimmerAnim.interpolate({
                              inputRange: [0, 0.5, 1],
                              outputRange: [0, 0.3, 0],
                            }),
                          },
                        ]}
                      />
                      <Text style={styles.pointsValue}>{pointsBreakdown.total.toLocaleString('en-US')}</Text>
                    </View>
                    
                    <View style={styles.breakdown}>
                      <View style={styles.breakdownRow}>
                        <Text style={styles.breakdownLabel}>Base (Net Worth)</Text>
                        <Text style={styles.breakdownValue}>+{pointsBreakdown.basePoints.toLocaleString('en-US')}</Text>
                      </View>
                      {pointsBreakdown.achievementBonus > 0 && (
                        <View style={styles.breakdownRow}>
                          <Text style={styles.breakdownLabel}>Achievements</Text>
                          <Text style={styles.breakdownValue}>+{pointsBreakdown.achievementBonus.toLocaleString('en-US')}</Text>
                        </View>
                      )}
                      {pointsBreakdown.achievementHunterBonus > 0 && (
                        <View style={styles.breakdownRow}>
                          <Text style={styles.breakdownLabel}>Achievement Hunter</Text>
                          <Text style={styles.breakdownValue}>+{pointsBreakdown.achievementHunterBonus.toLocaleString('en-US')}</Text>
                        </View>
                      )}
                      {pointsBreakdown.generationBonus > 0 && (
                        <View style={styles.breakdownRow}>
                          <Text style={styles.breakdownLabel}>Generations</Text>
                          <Text style={styles.breakdownValue}>+{pointsBreakdown.generationBonus.toLocaleString('en-US')}</Text>
                        </View>
                      )}
                      {pointsBreakdown.ageBonus > 0 && (
                        <View style={styles.breakdownRow}>
                          <Text style={styles.breakdownLabel}>Age Bonus</Text>
                          <Text style={styles.breakdownValue}>+{pointsBreakdown.ageBonus.toLocaleString('en-US')}</Text>
                        </View>
                      )}
                      {pointsBreakdown.careerBonus > 0 && (
                        <View style={styles.breakdownRow}>
                          <Text style={styles.breakdownLabel}>Maxed Careers</Text>
                          <Text style={styles.breakdownValue}>+{pointsBreakdown.careerBonus.toLocaleString('en-US')}</Text>
                        </View>
                      )}
                      {pointsBreakdown.propertyBonus > 0 && (
                        <View style={styles.breakdownRow}>
                          <Text style={styles.breakdownLabel}>Properties</Text>
                          <Text style={styles.breakdownValue}>+{pointsBreakdown.propertyBonus.toLocaleString('en-US')}</Text>
                        </View>
                      )}
                      {pointsBreakdown.companyBonus > 0 && (
                        <View style={styles.breakdownRow}>
                          <Text style={styles.breakdownLabel}>Companies</Text>
                          <Text style={styles.breakdownValue}>+{pointsBreakdown.companyBonus.toLocaleString('en-US')}</Text>
                        </View>
                      )}
                      {pointsBreakdown.childBonus > 0 && (
                        <View style={styles.breakdownRow}>
                          <Text style={styles.breakdownLabel}>Children</Text>
                          <Text style={styles.breakdownValue}>+{pointsBreakdown.childBonus.toLocaleString('en-US')}</Text>
                        </View>
                      )}
                      {pointsBreakdown.multiplier > 1 && (
                        <View style={styles.breakdownRow}>
                          <Text style={styles.breakdownLabel}>Prestige Multiplier</Text>
                          <Text style={styles.breakdownValue}>×{pointsBreakdown.multiplier.toFixed(2)}</Text>
                        </View>
                      )}
                      {selectedPath === 'child' && (
                        <View style={styles.breakdownRow}>
                          <Text style={styles.breakdownLabel}>Child Path Bonus</Text>
                          <Text style={styles.breakdownValue}>+{pointsBreakdown.childPathBonus}%</Text>
                        </View>
                      )}
                    </View>
                  </View>
                </View>

                {/* Lifetime Stats - Clean Grid */}
                <View style={styles.statsCard}>
                  <Text style={styles.sectionTitle}>Lifetime Achievements</Text>
                  <View style={styles.statsGrid}>
                    <View style={styles.statItem}>
                      <View style={[styles.statIconContainer, { backgroundColor: 'rgba(16, 185, 129, 0.15)' }]}>
                        <DollarSign size={18} color="#10B981" />
                      </View>
                      <Text style={styles.statValue}>
                        {formatMoney(prestigeData?.lifetimeStats?.totalMoneyEarned || 0)}
                      </Text>
                      <Text style={styles.statLabel}>Total Earned</Text>
                    </View>
                    <View style={styles.statItem}>
                      <View style={[styles.statIconContainer, { backgroundColor: 'rgba(59, 130, 246, 0.15)' }]}>
                        <Calendar size={18} color="#3B82F6" />
                      </View>
                      <Text style={styles.statValue}>
                        {prestigeData?.lifetimeStats?.totalWeeksLived || 0}
                      </Text>
                      <Text style={styles.statLabel}>Weeks Lived</Text>
                    </View>
                    <View style={styles.statItem}>
                      <View style={[styles.statIconContainer, { backgroundColor: 'rgba(245, 158, 11, 0.15)' }]}>
                        <Award size={18} color="#F59E0B" />
                      </View>
                      <Text style={styles.statValue}>
                        {prestigeData?.lifetimeStats?.achievementsUnlocked || 0}
                      </Text>
                      <Text style={styles.statLabel}>Achievements</Text>
                    </View>
                    <View style={styles.statItem}>
                      <View style={[styles.statIconContainer, { backgroundColor: 'rgba(139, 92, 246, 0.15)' }]}>
                        <Users size={18} color="#8B5CF6" />
                      </View>
                      <Text style={styles.statValue}>
                        {prestigeData?.lifetimeStats?.totalChildren || 0}
                      </Text>
                      <Text style={styles.statLabel}>Children</Text>
                    </View>
                  </View>
                </View>

                {/* Path Selection - Elegant Cards */}
                <Text style={[styles.sectionTitle, styles.pathSectionTitle]}>Choose Your Path</Text>

                {/* Reset Path */}
                <TouchableOpacity accessibilityRole="button"
                  style={[
                    styles.pathCard,
                    selectedPath === 'reset' && styles.pathCardSelected,
                  ]}
                  onPress={() => setSelectedPath('reset')}
                  activeOpacity={0.8}
                >
                  <View style={[
                    styles.pathCardInner,
                    selectedPath === 'reset' && styles.pathCardInnerSelected,
                  ]}>
                    <View style={styles.pathHeader}>
                      <View style={[
                        styles.pathIconContainer,
                        selectedPath === 'reset' && styles.pathIconContainerSelected,
                      ]}>
                        <RotateCcw size={22} color={selectedPath === 'reset' ? '#3B82F6' : uiPalette.muted} />
                      </View>
                      <View style={styles.pathTextContainer}>
                        <Text style={[
                          styles.pathTitle,
                          selectedPath === 'reset' && styles.pathTitleSelected,
                        ]}>
                          Reset to Age 18
                        </Text>
                        <Text style={[
                          styles.pathDescription,
                          selectedPath === 'reset' && styles.pathDescriptionSelected,
                        ]}>
                          Start fresh with a new character at age 18. All starting bonuses apply.
                        </Text>
                      </View>
                      {selectedPath === 'reset' && (
                        <View style={styles.checkmarkContainer}>
                          <Check size={20} color="#3B82F6" />
                        </View>
                      )}
                    </View>
                    <View style={styles.pathBenefits}>
                      <View style={styles.benefitItem}>
                        <Check size={14} color={selectedPath === 'reset' ? uiPalette.blue : uiPalette.muted} />
                        <Text style={[
                          styles.benefitText,
                          selectedPath === 'reset' && styles.benefitTextSelected,
                        ]}>
                          Full reset
                        </Text>
                      </View>
                      <View style={styles.benefitItem}>
                        <Check size={14} color={selectedPath === 'reset' ? uiPalette.blue : uiPalette.muted} />
                        <Text style={[
                          styles.benefitText,
                          selectedPath === 'reset' && styles.benefitTextSelected,
                        ]}>
                          All starting bonuses
                        </Text>
                      </View>
                      <View style={styles.benefitItem}>
                        <Check size={14} color={selectedPath === 'reset' ? uiPalette.blue : uiPalette.muted} />
                        <Text style={[
                          styles.benefitText,
                          selectedPath === 'reset' && styles.benefitTextSelected,
                        ]}>
                          Clean slate
                        </Text>
                      </View>
                    </View>
                    {selectedPath === 'reset' && (
                      <View style={styles.characterImage}>
                        <CharacterAvatar
                          source={gameState.userProfile}
                          seed={gameState.userProfile?.name}
                          sex={gameState.userProfile?.sex || 'male'}
                          age={18}
                          size={76}
                        />
                      </View>
                    )}
                  </View>
                </TouchableOpacity>

                {/* Child Path */}
                <TouchableOpacity
                  style={[
                    styles.pathCard,
                    selectedPath === 'child' && styles.pathCardSelected,
                    children.length === 0 && styles.pathCardDisabled,
                  ]}
                  onPress={() => children.length > 0 && setSelectedPath('child')}
                  activeOpacity={children.length > 0 ? 0.8 : 1}
                  disabled={children.length === 0}
                  // With children, the per-child heir buttons live INSIDE this
                  // card, and an accessible card hides them from VoiceOver - so
                  // the card steps out of the tree and each child is its own
                  // button (picking one also picks this path).
                  accessible={children.length === 0}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: children.length === 0, selected: selectedPath === 'child' }}
                >
                  <View style={[
                    styles.pathCardInner,
                    selectedPath === 'child' && styles.pathCardInnerSelected,
                    children.length === 0 && styles.pathCardInnerDisabled,
                  ]}>
                    <View style={styles.pathHeader}>
                      <View style={[
                        styles.pathIconContainer,
                        selectedPath === 'child' && styles.pathIconContainerSelected,
                        children.length === 0 && styles.pathIconContainerDisabled,
                      ]}>
                        <Users size={22} color={selectedPath === 'child' ? '#8B5CF6' : children.length === 0 ? uiPalette.lightSecondary : uiPalette.muted} />
                      </View>
                      <View style={styles.pathTextContainer}>
                        <Text style={[
                          styles.pathTitle,
                          selectedPath === 'child' && styles.pathTitleSelected,
                          children.length === 0 && styles.pathTitleDisabled,
                        ]}>
                          Continue as Child
                        </Text>
                        <Text style={[
                          styles.pathDescription,
                          selectedPath === 'child' && styles.pathDescriptionSelected,
                          children.length === 0 && styles.pathDescriptionDisabled,
                        ]}>
                          {children.length === 0
                            ? 'Have children to unlock this path'
                            : 'Continue your legacy as one of your children. Inherit some stats and family connections.'}
                        </Text>
                      </View>
                      {selectedPath === 'child' && children.length > 0 && (
                        <View style={styles.checkmarkContainer}>
                          <Check size={20} color="#8B5CF6" />
                        </View>
                      )}
                    </View>
                    {children.length > 0 && (
                      <>
                        <View style={styles.pathBenefits}>
                          <View style={styles.benefitItem}>
                            <Check size={14} color={selectedPath === 'child' ? '#A78BFA' : uiPalette.muted} />
                            <Text style={[
                              styles.benefitText,
                              selectedPath === 'child' && styles.benefitTextSelected,
                            ]}>
                              Inherit stats
                            </Text>
                          </View>
                          <View style={styles.benefitItem}>
                            <Check size={14} color={selectedPath === 'child' ? '#A78BFA' : uiPalette.muted} />
                            <Text style={[
                              styles.benefitText,
                              selectedPath === 'child' && styles.benefitTextSelected,
                            ]}>
                              Family connections
                            </Text>
                          </View>
                          <View style={styles.benefitItem}>
                            <Check size={14} color={selectedPath === 'child' ? '#A78BFA' : uiPalette.muted} />
                            <Text style={[
                              styles.benefitText,
                              selectedPath === 'child' && styles.benefitTextSelected,
                            ]}>
                              +25% prestige points
                            </Text>
                          </View>
                        </View>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.childrenScroll}>
                          {children.map(child => {
                            const isSelected = selectedChildId === child.id;
                            const childAge = Math.max(18, Math.floor(child.age || 18));
                            return (
                              <TouchableOpacity
                                key={child.id}
                                style={[
                                  styles.childCard,
                                  isSelected && styles.childCardSelected,
                                ]}
                                onPress={() => {
                                  setSelectedPath('child');
                                  setSelectedChildId(child.id);
                                }}
                                activeOpacity={0.8}
                                accessibilityRole="button"
                                accessibilityLabel={`Continue as ${child.name}, age ${childAge}`}
                                accessibilityState={{ selected: isSelected }}
                              >
                                <View style={styles.childImage}>
                                  <CharacterAvatar
                                    seed={child.id}
                                    sex={child.gender || 'male'}
                                    age={childAge}
                                    size={56}
                                    parents={childParentSources(gameState)}
                                  />
                                </View>
                                <Text style={[
                                  styles.childName,
                                  isSelected && styles.childNameSelected,
                                ]}>
                                  {child.name}
                                </Text>
                                <Text style={styles.childAge}>
                                  Age {childAge}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </ScrollView>
                      </>
                    )}
                  </View>
                </TouchableOpacity>

                {/* Active Bonuses */}
                {prestigeData && prestigeData.unlockedBonuses.length > 0 && (() => {
                  // The catalogue NAME, once per bonus with its level. This
                  // printed the raw id with underscores swapped for spaces
                  // ("starting money 1"), once per stacked level.
                  const levels = new Map<string, number>();
                  for (const id of prestigeData.unlockedBonuses) levels.set(id, (levels.get(id) ?? 0) + 1);
                  const badges = [...levels.entries()].map(([id, level]) => {
                    const name = getBonusById(id)?.name ?? id.replace(/_/g, ' ');
                    return { id, label: level > 1 ? `${name} x${level}` : name };
                  });
                  return (
                  <View style={styles.bonusesCard}>
                    <Text style={styles.sectionTitle}>Active Bonuses</Text>
                    <View style={styles.bonusesList}>
                      {badges.slice(0, 5).map((badge) => (
                        <View key={badge.id} style={styles.bonusBadge}>
                          <Text style={styles.bonusBadgeText}>{badge.label}</Text>
                        </View>
                      ))}
                      {badges.length > 5 && (
                        <Text style={styles.moreBonuses}>
                          +{badges.length - 5} more
                        </Text>
                      )}
                    </View>
                  </View>
                  );
                })()}
              </>
            ) : (
              // Confirmation View
              <View style={styles.confirmationView}>
                <Text style={styles.confirmationTitle}>Prestige</Text>
                <Text style={styles.confirmationText}>
                  You will reset your character and lose:
                </Text>
                <View style={styles.warningList}>
                  <View style={styles.listItem}>
                    <Text style={styles.listBullet}>•</Text>
                    <Text style={styles.warningItem}>
                      All money, items, properties, and companies
                    </Text>
                  </View>
                  <View style={styles.listItem}>
                    <Text style={styles.listBullet}>•</Text>
                    <Text style={styles.warningItem}>Current career progress</Text>
                  </View>
                  <View style={styles.listItem}>
                    <Text style={styles.listBullet}>•</Text>
                    <Text style={styles.warningItem}>Current relationships (except family tree)</Text>
                  </View>
                </View>
                <Text style={[styles.confirmationText, styles.confirmationTextSpacing]}>
                  You will keep:
                </Text>
                <View style={styles.keepList}>
                  <View style={styles.listItem}>
                    <Text style={styles.listBullet}>•</Text>
                    <Text style={styles.keepItem}>Prestige points and bonuses</Text>
                  </View>
                  <View style={styles.listItem}>
                    <Text style={styles.listBullet}>•</Text>
                    <Text style={styles.keepItem}>Achievements and gems</Text>
                  </View>
                  <View style={styles.listItem}>
                    <Text style={styles.listBullet}>•</Text>
                    <Text style={styles.keepItem}>Family tree and lineage</Text>
                  </View>
                </View>
                <TouchableOpacity accessibilityRole="button"
                  style={styles.lifeStoryButton}
                  onPress={() => setShowLifeStory(true)}
                  activeOpacity={0.7}
                >
                  <BookOpen size={18} color="#8B5CF6" />
                  <Text style={styles.lifeStoryButtonText}>View Your Life Story</Text>
                </TouchableOpacity>

                <View style={styles.pointsEarnedContainer}>
                  <Text style={styles.pointsEarned}>
                    You will earn {pointsBreakdown.total.toLocaleString('en-US')} prestige points!
                  </Text>
                </View>
              </View>
            )}
            </ScrollView>

            {/* Action Buttons */}
            {pendingSave && <Text accessibilityRole="alert" style={styles.subtitle}>Your new life needs saving. Retry without resetting again.</Text>}
            {!pendingSave && pregnancyBlock && <Text accessibilityRole="alert" style={styles.subtitle}>{pregnancyBlock}</Text>}
            <View style={styles.actions}>
              <TouchableOpacity accessibilityRole="button"
                style={styles.cancelButton}
                disabled={saving || !!pendingSave}
                onPress={showConfirmation ? () => setShowConfirmation(false) : onClose}
                activeOpacity={0.7}
              >
                <Text style={styles.cancelButtonText}>
                  {showConfirmation ? 'Back' : 'Cancel'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.prestigeButton,
                  confirmDisabled && styles.buttonDisabled,
                ]}
                onPress={() => {
                  if (confirmDisabled) {
                    return;
                  }
                  if (showConfirmation || pendingSave) {
                    void handleConfirm();
                  } else {
                    setShowConfirmation(true);
                  }
                }}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityState={{ busy: saving, disabled: confirmDisabled }}
                disabled={confirmDisabled}
              >
                <Crown size={18} color={uiPalette.white} />
                <Text style={styles.prestigeButtonText}>
                  {saving ? 'Saving...' : pendingSave ? 'Retry save' : 'Prestige'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </Animated.View>
        {/* Post-prestige celebration - the game's apex moment. Rendered on top
            of everything in this modal (the state behind it has already been
            reset, so the ordinary content is meaningless now). */}
        {celebration && (
          <View style={styles.celebrationFill}>
            <ConfettiBurst play={!reducedMotion} />
            <View style={styles.celebrationCard}>
              <View style={styles.celebrationCrest}>
                <Crown size={scale(44)} color="#FBBF24" />
              </View>
              <Text style={styles.celebrationKicker}>
                {celebration.heir ? 'THE LEGACY CONTINUES' : 'A NEW LIFE BEGINS'}
              </Text>
              <Text style={styles.celebrationTitle}>Prestige {celebration.level}</Text>
              <Text style={styles.celebrationPoints}>
                +{celebration.points.toLocaleString('en-US')} prestige points
              </Text>
              <Text style={styles.celebrationBody}>
                {celebration.heir
                  ? 'Your heir takes up everything you built. Spend your points in the Prestige Shop.'
                  : 'Everything you earned echoes forward. Spend your points in the Prestige Shop.'}
              </Text>
              <TouchableOpacity
                style={styles.celebrationButton}
                onPress={handleCelebrationDone}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Continue to your new life"
              >
                <Text style={styles.celebrationButtonText}>Continue</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>
      <LifeStoryModal visible={showLifeStory} onClose={() => setShowLifeStory(false)} />
      {/* iOS presents an RN Modal from the view controller nearest its mount
          point, so the ROOT AlertHost's dialog cannot present while this Modal
          covers the screen - the tap that raised it looks dead. This nested
          host registers on top of the gameAlert stack while this Modal is up.
          See __tests__/tooling/nestedAlertHosts.test.ts. */}
      <AlertHost />
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  container: {
    width: '100%',
    maxWidth: 500,
    height: '85%',
    maxHeight: 700,
  },
  content: {
    backgroundColor: uiPalette.navy,
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    ...Platform.select({
      web: { boxShadow: '0px 20px 30px rgba(0, 0, 0, 0.5)' } as any,
      default: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 20 },
        shadowOpacity: 0.5,
        shadowRadius: 30,
      },
    }),
    elevation: 20,
    height: '100%',
    flexDirection: 'column',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 24,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    flex: 1,
  },
  iconContainer: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(251, 191, 36, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  headerText: {
    flex: 1,
  },
  title: {
    ...tier1Title,
    color: uiPalette.white,
  },
  subtitle: {
    fontSize: fontScale(14),
    color: uiPalette.muted,
    marginTop: 4,
    fontWeight: '500',
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 20,
  },
  pointsCard: {
    margin: 20,
    marginBottom: 24,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: 'rgba(251, 191, 36, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  pointsCardInner: {
    padding: 24,
    position: 'relative',
    overflow: 'hidden',
  },
  shimmerOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    width: 50,
  },
  pointsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 16,
  },
  pointsTitle: {
    fontSize: fontScale(16),
    fontWeight: '600',
    color: '#FBBF24',
    letterSpacing: 0.5,
  },
  pointsValueContainer: {
    position: 'relative',
    marginBottom: 20,
  },
  pointsValue: {
    ...tier1Value,
    color: uiPalette.white,
  },
  breakdown: {
    gap: 12,
    paddingTop: 20,
    borderTopWidth: 1,
    borderTopColor: 'rgba(251, 191, 36, 0.2)',
  },
  breakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  breakdownLabel: {
    fontSize: fontScale(13),
    color: uiPalette.secondary,
    fontWeight: '500',
  },
  breakdownValue: {
    fontSize: fontScale(13),
    fontWeight: '700',
    color: '#FBBF24',
  },
  statsCard: {
    marginHorizontal: 20,
    marginBottom: 24,
    padding: 20,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
  },
  sectionTitle: {
    ...tier2,
    color: uiPalette.white,
    marginBottom: 16,
  },
  pathSectionTitle: {
    marginTop: 8,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  statItem: {
    flex: 1,
    minWidth: '45%',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
  },
  statIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  statValue: {
    fontSize: fontScale(16),
    fontWeight: '700',
    color: uiPalette.white,
    marginTop: 4,
  },
  statLabel: {
    fontSize: fontScale(11),
    color: uiPalette.muted,
    marginTop: 4,
    fontWeight: '500',
  },
  pathCard: {
    marginHorizontal: 20,
    marginBottom: 16,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  pathCardSelected: {
    borderColor: 'rgba(255, 255, 255, 0.5)',
  },
  pathCardDisabled: {
    opacity: 0.5,
  },
  pathCardInner: {
    padding: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
  },
  pathCardInnerSelected: {
    backgroundColor: 'rgba(59, 130, 246, 0.1)',
  },
  pathCardInnerDisabled: {
    backgroundColor: 'rgba(75, 85, 99, 0.1)',
  },
  pathHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 16,
    marginBottom: 16,
  },
  pathIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(107, 114, 128, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  pathIconContainerSelected: {
    backgroundColor: 'rgba(59, 130, 246, 0.2)',
  },
  pathIconContainerDisabled: {
    backgroundColor: 'rgba(75, 85, 99, 0.2)',
  },
  pathTextContainer: {
    flex: 1,
  },
  pathTitle: {
    ...tier2,
    color: uiPalette.white,
    marginBottom: 6,
  },
  pathTitleSelected: {
    color: uiPalette.blue,
  },
  pathTitleDisabled: {
    color: uiPalette.muted,
  },
  pathDescription: {
    fontSize: fontScale(13),
    color: uiPalette.muted,
    lineHeight: fontScale(20),
  },
  pathDescriptionSelected: {
    color: '#93C5FD',
  },
  pathDescriptionDisabled: {
    color: uiPalette.muted,
  },
  checkmarkContainer: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(59, 130, 246, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  pathBenefits: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 4,
  },
  benefitItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  benefitText: {
    fontSize: fontScale(12),
    color: uiPalette.muted,
    fontWeight: '500',
  },
  benefitTextSelected: {
    color: '#93C5FD',
  },
  characterImage: {
    width: 80,
    height: 80,
    borderRadius: 40,
    marginTop: 16,
    alignSelf: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  childrenScroll: {
    marginTop: 16,
  },
  childCard: {
    width: 100,
    marginRight: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  childCardSelected: {
    borderColor: '#8B5CF6',
    backgroundColor: 'rgba(139, 92, 246, 0.15)',
  },
  childImage: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    width: 60,
    height: 60,
    borderRadius: 30,
    marginBottom: 8,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  childName: {
    fontSize: fontScale(12),
    fontWeight: '600',
    color: uiPalette.white,
    textAlign: 'center',
  },
  childNameSelected: {
    color: '#A78BFA',
  },
  childAge: {
    fontSize: fontScale(10),
    color: uiPalette.muted,
    marginTop: 4,
  },
  bonusesCard: {
    marginHorizontal: 20,
    marginBottom: 24,
    padding: 20,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
  },
  bonusesList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  bonusBadge: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(59, 130, 246, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  bonusBadgeText: {
    fontSize: fontScale(11),
    fontWeight: '600',
    color: uiPalette.blue,
    textTransform: 'capitalize',
  },
  moreBonuses: {
    fontSize: fontScale(12),
    color: uiPalette.muted,
    alignSelf: 'center',
    fontWeight: '500',
  },
  confirmationView: {
    padding: 24,
  },
  confirmationTitle: {
    ...tier1Title,
    color: uiPalette.white,
    marginBottom: 20,
    textAlign: 'center',
  },
  confirmationText: {
    fontSize: fontScale(15),
    color: uiPalette.secondary,
    marginBottom: 16,
    fontWeight: '500',
    lineHeight: fontScale(22),
  },
  confirmationTextSpacing: {
    marginTop: 8,
  },
  warningList: {
    marginBottom: 20,
  },
  keepList: {
    marginBottom: 20,
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 10,
    gap: 8,
  },
  listBullet: {
    fontSize: fontScale(16),
    color: uiPalette.muted,
    marginTop: 2,
  },
  warningItem: {
    fontSize: fontScale(14),
    color: '#F87171',
    flex: 1,
    lineHeight: fontScale(20),
  },
  keepItem: {
    fontSize: fontScale(14),
    color: '#34D399',
    flex: 1,
    lineHeight: fontScale(20),
  },
  lifeStoryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 16,
    padding: 14,
    borderRadius: 12,
    backgroundColor: 'rgba(139, 92, 246, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  lifeStoryButtonText: {
    fontSize: fontScale(14),
    fontWeight: '600',
    color: '#A78BFA',
  },
  pointsEarnedContainer: {
    marginTop: 24,
    marginBottom: 8,
    padding: 20,
    borderRadius: 16,
    backgroundColor: 'rgba(251, 191, 36, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  pointsEarned: {
    ...tier2,
    color: '#FBBF24',
    textAlign: 'center',
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
    padding: 20,
    paddingTop: 0,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.1)',
  },
  cancelButton: {
    flex: 1,
    minHeight: 52,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  cancelButtonText: {
    fontSize: fontScale(16),
    fontWeight: '600',
    color: uiPalette.muted,
  },
  prestigeButton: {
    flex: 1,
    minHeight: 52,
    borderRadius: 12,
    backgroundColor: '#F59E0B',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
    ...Platform.select({
      web: { boxShadow: '0px 4px 8px rgba(245, 158, 11, 0.3)' } as any,
      default: {
        shadowColor: '#F59E0B',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
      },
    }),
    elevation: 4,
  },
  prestigeButtonText: {
    fontSize: fontScale(16),
    fontWeight: '700',
    color: uiPalette.white,
    letterSpacing: 0.2,
    flexShrink: 1,
  },
  buttonDisabled: {
    opacity: 0.5,
    backgroundColor: uiPalette.lightSecondary,
  },
  celebrationFill: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: uiPalette.navy,
    justifyContent: 'center',
    alignItems: 'center',
    padding: responsiveSpacing.lg,
  },
  celebrationCard: {
    alignItems: 'center',
    maxWidth: scale(420),
    width: '100%',
  },
  celebrationCrest: {
    width: scale(96),
    height: scale(96),
    borderRadius: responsiveBorderRadius.full,
    backgroundColor: 'rgba(251, 191, 36, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: responsiveSpacing.lg,
  },
  celebrationKicker: {
    fontSize: responsiveFontSize.xs,
    fontWeight: '800',
    letterSpacing: 2,
    color: '#FBBF24',
    marginBottom: responsiveSpacing.sm,
  },
  celebrationTitle: {
    fontSize: responsiveFontSize['4xl'],
    fontWeight: '800',
    color: uiPalette.white,
    marginBottom: responsiveSpacing.sm,
  },
  celebrationPoints: {
    fontSize: responsiveFontSize.xl,
    fontWeight: '700',
    color: '#FBBF24',
    marginBottom: responsiveSpacing.md,
  },
  celebrationBody: {
    fontSize: responsiveFontSize.md,
    color: uiPalette.muted,
    textAlign: 'center',
    lineHeight: fontScale(22),
    marginBottom: responsiveSpacing.xl,
  },
  celebrationButton: {
    minHeight: scale(52),
    borderRadius: responsiveBorderRadius.lg,
    backgroundColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: responsiveSpacing['2xl'],
    alignSelf: 'stretch',
  },
  celebrationButtonText: {
    fontSize: fontScale(16),
    fontWeight: '700',
    color: uiPalette.white,
    letterSpacing: 0.2,
  },
});

export default React.memo(PrestigeModal);
