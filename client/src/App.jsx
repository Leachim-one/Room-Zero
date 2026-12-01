import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { NowProvider } from './context/NowContext';
import { ToastProvider } from './context/ToastContext';
import { PreferencesProvider } from './context/PreferencesContext';
import { FeatureTogglesProvider } from './context/FeatureTogglesContext';
import { FeatureRouteGuard } from './components/FeatureRouteGuard';
import { ModuleRegistryProvider } from './modules/navigation/ModuleRegistryContext';
import { ModuleRouteGuard } from './modules/navigation/ModuleRouteGuard';
import { resolveFeatureForBodyweightTab } from './config/featureRegistry';
import { ProtectedRoute } from './components/ProtectedRoute';
import { PublicRoute } from './components/PublicRoute';
import { RootLayout } from './layouts/RootLayout';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { DashboardPage } from './pages/DashboardPage';
import { CSPage } from './pages/CSPage';
import { DrillPage } from './pages/DrillPage';
import { LanguagesPage } from './pages/LanguagesPage';
import { BodyweightPage } from './pages/BodyweightPage';
import ChessPage from './pages/ChessPage';
import { CalendarPage } from './pages/CalendarPage';
import { SettingsPage } from './pages/SettingsPage';
import PoseEditorPage from './pages/PoseEditorPage';
import AnimationQAPage from './pages/AnimationQAPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ErrorBoundary } from './components/ErrorBoundary';

const DesignSystemShowcase = lazy(() => import('./design/DesignSystemShowcase'));
const DesignPreviewRouter = lazy(() => import('./design/DesignPreviewRouter'));
const ConquestPage = lazy(() => import('./modules/conquest/ConquestPage'));
const TreasuryPage = lazy(() => import('./modules/treasury/TreasuryPage'));
const LibraryPage = lazy(() => import('./modules/library/LibraryPage'));
const ScentLabPage = lazy(() => import('./modules/scent-lab/ScentLabPage'));
const MotivationAdminPage = lazy(() => import('./modules/motivation/MotivationAdminPage'));

const ModuleRouteFallback = () => (
  <div className="min-h-[40vh] flex items-center justify-center">
    <div className="flex flex-col items-center gap-3">
      <div className="w-7 h-7 border-2 border-[var(--border-subtle)] border-t-[var(--accent)] rounded-full animate-spin" />
      <span className="text-xs uppercase tracking-widest text-[var(--text-muted)] font-mono">
        Loading Module…
      </span>
    </div>
  </div>
);

export default function App() {
  return (
    <ErrorBoundary name="White Room Operating System">
      <BrowserRouter>
        <AuthProvider>
          <PreferencesProvider>
            <NowProvider>
              <ToastProvider>
              <FeatureTogglesProvider>
              <ModuleRegistryProvider>
              <Routes>
              {/* Isolated Phase D2–D3 Redesign Showcase & Previews */}
              <Route
                path="/dev/design-system"
                element={
                  <ErrorBoundary name="Design System Showcase">
                    <Suspense fallback={<div style={{ padding: 24 }}>Loading design system…</div>}>
                      <DesignSystemShowcase />
                    </Suspense>
                  </ErrorBoundary>
                }
              />
              <Route
                path="/dev/preview/:slug"
                element={
                  <ErrorBoundary name="Design Preview Workspace">
                    <Suspense fallback={<div style={{ padding: 24 }}>Loading preview…</div>}>
                      <DesignPreviewRouter />
                    </Suspense>
                  </ErrorBoundary>
                }
              />

              {/* Public Auth Routes */}
              <Route
                path="/login"
                element={
                  <ErrorBoundary name="Login Authentication">
                    <PublicRoute>
                      <LoginPage />
                    </PublicRoute>
                  </ErrorBoundary>
                }
              />
              <Route
                path="/register"
                element={
                  <ErrorBoundary name="Registration Portal">
                    <PublicRoute>
                      <RegisterPage />
                    </PublicRoute>
                  </ErrorBoundary>
                }
              />

              {/* Protected Application Routes */}
              <Route
                path="/"
                element={
                  <ProtectedRoute>
                    <RootLayout />
                  </ProtectedRoute>
                }
              >
                <Route
                  index
                  element={
                    <ErrorBoundary name="Dashboard Sector">
                      <DashboardPage />
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="cs"
                  element={
                    <ErrorBoundary name="CS Engineering Sector">
                      <CSPage />
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="drills"
                  element={
                    <ErrorBoundary name="Drills & Mental Maths">
                      <FeatureRouteGuard featureId="drills">
                        <DrillPage />
                      </FeatureRouteGuard>
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="languages"
                  element={
                    <ErrorBoundary name="Language Crucible">
                      <FeatureRouteGuard featureId="languages">
                        <LanguagesPage />
                      </FeatureRouteGuard>
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="writing"
                  element={<Navigate to="/languages?lang=fr&mode=write" replace />}
                />
                <Route
                  path="bodyweight"
                  element={
                    <ErrorBoundary name="Body Forge Calisthenics">
                      <FeatureRouteGuard featureId="bodyweight">
                        <BodyweightPage />
                      </FeatureRouteGuard>
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="bodyweight/:tab"
                  element={
                    <ErrorBoundary name="Body Forge Calisthenics">
                      <FeatureRouteGuard
                        featureResolver={({ tab }) => resolveFeatureForBodyweightTab(tab)}
                      >
                        <BodyweightPage />
                      </FeatureRouteGuard>
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="bodyweight/catalogue/:exerciseKey"
                  element={
                    <ErrorBoundary name="Body Forge Calisthenics">
                      <FeatureRouteGuard featureId="bodyweight">
                        <BodyweightPage />
                      </FeatureRouteGuard>
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="chess"
                  element={
                    <ErrorBoundary name="Chess Lab">
                      <FeatureRouteGuard featureId="chess">
                        <ChessPage />
                      </FeatureRouteGuard>
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="ventures"
                  element={
                    <ErrorBoundary name="Ventures">
                      <ModuleRouteGuard moduleId="conquest">
                        <Suspense fallback={<ModuleRouteFallback />}>
                          <ConquestPage />
                        </Suspense>
                      </ModuleRouteGuard>
                    </ErrorBoundary>
                  }
                />
                <Route path="conquest" element={<Navigate to="/ventures" replace />} />
                <Route
                  path="reading"
                  element={
                    <ErrorBoundary name="Reading">
                      <ModuleRouteGuard moduleId="library">
                        <Suspense fallback={<ModuleRouteFallback />}>
                          <LibraryPage />
                        </Suspense>
                      </ModuleRouteGuard>
                    </ErrorBoundary>
                  }
                />
                <Route path="library" element={<Navigate to="/reading" replace />} />
                <Route
                  path="scent-guide"
                  element={
                    <ErrorBoundary name="Scent Guide">
                      <ModuleRouteGuard moduleId="scent_lab">
                        <Suspense fallback={<ModuleRouteFallback />}>
                          <ScentLabPage />
                        </Suspense>
                      </ModuleRouteGuard>
                    </ErrorBoundary>
                  }
                />
                <Route path="scent-lab" element={<Navigate to="/scent-guide" replace />} />
                <Route
                  path="treasury"
                  element={
                    <ErrorBoundary name="Treasury">
                      <ModuleRouteGuard moduleId="treasury">
                        <Suspense fallback={<ModuleRouteFallback />}>
                          <TreasuryPage />
                        </Suspense>
                      </ModuleRouteGuard>
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="motivation"
                  element={
                    <ErrorBoundary name="Motivation Engine">
                      <Suspense fallback={<ModuleRouteFallback />}>
                        <MotivationAdminPage />
                      </Suspense>
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="calendar"
                  element={
                    <ErrorBoundary name="Unified Activity Calendar">
                      <CalendarPage />
                    </ErrorBoundary>
                  }
                />
                <Route path="stats" element={<Navigate to="/calendar" replace />} />
                <Route
                  path="settings"
                  element={
                    <ErrorBoundary name="Settings & Protocol Controls">
                      <SettingsPage />
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="dev/pose-editor"
                  element={
                    <ErrorBoundary name="Kinematic Pose Editor">
                      <PoseEditorPage />
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="dev/animation-qa"
                  element={
                    <ErrorBoundary name="2D Animation QA Gallery">
                      <AnimationQAPage />
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="*"
                  element={
                    <ErrorBoundary name="Sector Not Found">
                      <NotFoundPage />
                    </ErrorBoundary>
                  }
                />
              </Route>
              </Routes>
              </ModuleRegistryProvider>
              </FeatureTogglesProvider>
              </ToastProvider>
            </NowProvider>
          </PreferencesProvider>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
