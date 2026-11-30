import React from 'react';
import { Wallet } from 'lucide-react';
import { ModulePlaceholderPage } from '../navigation/ModulePlaceholderPage';

export default function TreasuryPage() {
  return (
    <ModulePlaceholderPage
      id="treasury"
      title="Treasury"
      eyebrow="Personal Finance · Beside Calendar"
      description="Private encrypted Naira tracking, non-judgmental spending insight, savings targets, and Telegram /finance chat."
      icon={Wallet}
      phaseBadge="Phase 4 Target"
      highlights={[
        'Field-level encryption at rest for amounts and personal notes',
        'Quick-add entries + Telegram /finance bot & bank alert parser',
        'Category and recipient breakdowns (Myself, Girlfriend, Responsibilities)',
        'Daily spending badge layer on the Calendar + export & delete controls',
      ]}
      note="Positioned immediately beside Calendar in the navbar. Telegram /finance integration and encrypted ledgers arrive in Phase 4."
    />
  );
}
