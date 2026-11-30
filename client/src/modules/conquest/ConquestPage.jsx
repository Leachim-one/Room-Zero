import React from 'react';
import { Target } from 'lucide-react';
import { ModulePlaceholderPage } from '../navigation/ModulePlaceholderPage';

export default function ConquestPage() {
  return (
    <ModulePlaceholderPage
      id="conquest"
      title="Conquest"
      eyebrow="Goal Tracks & Execution"
      description="Exclusive goal tracks for Meta AI Ads and Perfume E-commerce alongside your untouched CS Track primary roadmap."
      icon={Target}
      phaseBadge="Phase 3 Target"
      highlights={[
        'Exclusive track lock — never two active tracks at once',
        'Meta AI Ads lead pipeline, day-3/day-7 follow-ups, and jobs ledger',
        'Friday checkpoints with target vs actual and recovery actions',
        '3-minute daily execution log + Calendar Tracks sync',
      ]}
    />
  );
}
