import React from 'react';
import { MotiView } from '@/components/anim/MotiStub';
import { duration } from '@/lib/config/theme';

interface FadeInUpProps {
  delay?: number;
  children: React.ReactNode;
}

export default function FadeInUp({ delay = 0, children }: FadeInUpProps) {
  return (
    <MotiView
      from={{ opacity: 0, translateY: 8 }}
      animate={{ opacity: 1, translateY: 0 }}
      transition={{ type: 'timing', duration: duration.base, delay }}
    >
      {children}
    </MotiView>
  );
}
