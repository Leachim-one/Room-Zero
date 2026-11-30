import React from 'react';
import { FlaskConical } from 'lucide-react';
import { ModulePlaceholderPage } from '../navigation/ModulePlaceholderPage';

export default function ScentLabPage() {
  return (
    <ModulePlaceholderPage
      id="scent_lab"
      title="Scent Lab"
      eyebrow="Fragrance Catalog & Recommender"
      description="Curated Nigerian-market perfume catalog (NGN 3,500–35,000), occasion & weather recommender, shelf, and authenticity guide."
      icon={FlaskConical}
      phaseBadge="Phase 9 Target"
      highlights={[
        'Budget (NGN 3.5k–8k), Mid (8k–20k), and Premium (20k–35k) tiers',
        'Always 3–5 tailored picks across tiers for heat, harmattan, and occasion',
        'Owned shelf, wishlist, personal ratings, and fake-perfume checklist',
        'One-tap Treasury purchase logging and Perfume E-commerce linking',
      ]}
    />
  );
}
