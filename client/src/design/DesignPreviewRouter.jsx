import React from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { AppShellPreview } from './components/AppShellPreview';
import { PageHeader, Card, EmptyState } from './components/ui';
import '@fontsource-variable/inter';
import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource-variable/jetbrains-mono';
import './tokens.css';
import './designLayout.css';

export default function DesignPreviewRouter() {
  const { slug } = useParams();
  const [searchParams] = useSearchParams();
  const theme = searchParams.get('theme') === 'light' ? 'light' : 'dark';

  return (
    <AppShellPreview theme={theme} activeNav="dashboard">
      <PageHeader
        eyebrow="Phase D3 Preview"
        title={slug ? `Preview: ${slug}` : 'Room Zero Redesign Previews'}
        subtitle="Isolated preview workspace mounted for design review."
      />
      <Card>
        <EmptyState
          title={`Preview "${slug || 'index'}" ready for Phase D3 generation`}
          description="This isolated route shell is verified in Phase D2; full page mockups are populated in Phase D3."
        />
      </Card>
    </AppShellPreview>
  );
}
