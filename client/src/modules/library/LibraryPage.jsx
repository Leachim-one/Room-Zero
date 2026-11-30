import React from 'react';
import { BookOpen } from 'lucide-react';
import { ModulePlaceholderPage } from '../navigation/ModulePlaceholderPage';

export default function LibraryPage() {
  return (
    <ModulePlaceholderPage
      id="library"
      title="Library"
      eyebrow="Reading & Mastery"
      description="Your private EPUB, PDF, and TXT bookshelf with offline reading, progress streaks, and chapter mastery lessons."
      icon={BookOpen}
      phaseBadge="Phase 8 Target"
      highlights={[
        'Private book uploads (EPUB, PDF, TXT) never shared outside your account',
        'Offline reader with font controls, night mode, and saved position',
        'TOC chapter detection with progress bars and daily reading streaks',
        'Post-chapter 5-question quiz, practical lesson, 3 exercises, and moral',
      ]}
      note="Library defaults to ON so you can test navigation and toggling right away. Toggle it off in Settings → Modules to hide it from the navbar and redirect /library to Dashboard."
    />
  );
}
