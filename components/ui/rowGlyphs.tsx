/**
 * Plain lucide glyphs for list rows that used to draw an emoji (Immersive 2
 * W6): the pet shop's food, toys and clinic services, the elder activities
 * and the luxury collections.
 *
 * These are chrome, not world objects, so they are icons in the row's neutral
 * text token, never a lit bake and never an emoji. Every map has a fallback,
 * so a new catalogue id still gets a glyph.
 */
import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import {
  Apple,
  BookOpen,
  Bone,
  Briefcase,
  Circle,
  Coffee,
  Crown,
  Drumstick,
  Flashlight,
  Gem,
  GraduationCap,
  Ham,
  HandHeart,
  HeartPulse,
  Landmark,
  Luggage,
  Medal,
  PawPrint,
  Pill,
  Plane,
  Puzzle,
  Salad,
  Scissors,
  Ship,
  Smile,
  Soup,
  Sparkles,
  Stethoscope,
  Syringe,
  Trophy,
  Users,
  Utensils,
  Volleyball,
  Waypoints,
} from 'lucide-react-native';
import { scale } from '@/utils/scaling';

export type RowGlyphIcon = React.ComponentType<{ size?: number; color?: string; style?: StyleProp<ViewStyle> }>;

export const PET_FOOD_GLYPH: Readonly<Record<string, RowGlyphIcon>> = {
  basic: Soup,
  premium: Ham,
  luxury: Drumstick,
  organic: Salad,
  gourmet: Utensils,
  treats: Bone,
};

export const PET_TOY_GLYPH: Readonly<Record<string, RowGlyphIcon>> = {
  ball: Volleyball,
  rope: Waypoints,
  puzzle: Puzzle,
  laser: Flashlight,
  plush: Smile,
  wheel: Circle,
};

export const VET_SERVICE_GLYPH: Readonly<Record<string, RowGlyphIcon>> = {
  checkup: Stethoscope,
  vaccination: Syringe,
  treatment: Pill,
  surgery: HeartPulse,
  dental: Sparkles,
  grooming: Scissors,
};

export const ELDER_ACTIVITY_GLYPH: Readonly<Record<string, RowGlyphIcon>> = {
  write_memoir: BookOpen,
  mentor_youth: GraduationCap,
  spoil_grandchildren: Smile,
  bucket_list_trip: Plane,
  volunteer: HandHeart,
  reconnect_friends: Coffee,
  coach_sports: Medal,
  travel_club: Luggage,
  part_time_consulting: Briefcase,
  lifelong_learning: Apple,
};

export const LUXURY_COLLECTION_GLYPH: Readonly<Record<string, RowGlyphIcon>> = {
  set_entry: Medal,
  set_premium: Medal,
  set_elite: Medal,
  set_ultra: Gem,
  set_fleet: Ship,
  set_old_money: Landmark,
  set_complete: Crown,
};

/** The medal tiers, spelled out: colour alone is not a tier (W6). */
export const LUXURY_COLLECTION_TIER: Readonly<Record<string, string>> = {
  set_entry: 'Bronze',
  set_premium: 'Silver',
  set_elite: 'Gold',
};

export const ROW_GLYPH_FALLBACK = {
  petFood: Bone,
  petToy: PawPrint,
  vetService: Stethoscope,
  elderActivity: Users,
  luxuryCollection: Trophy,
} as const satisfies Record<string, RowGlyphIcon>;

export function rowGlyph(
  map: Readonly<Record<string, RowGlyphIcon>>,
  id: string | null | undefined,
  fallback: RowGlyphIcon,
): RowGlyphIcon {
  return (id && map[id]) || fallback;
}

export interface RowGlyphProps {
  icon: RowGlyphIcon;
  /** The row's neutral text token (theme.textSecondary or the card's muted). */
  color: string;
  size?: number;
  testID?: string;
}

/** A decorative row glyph; the row's own text carries the meaning. */
export function RowGlyph({ icon: Icon, color, size = 20, testID }: RowGlyphProps) {
  return (
    <View testID={testID} accessible={false} importantForAccessibility="no-hide-descendants">
      <Icon size={scale(size)} color={color} />
    </View>
  );
}
