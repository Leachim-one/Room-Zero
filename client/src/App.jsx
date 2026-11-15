import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { PreferencesProvider } from './context/PreferencesContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { PublicRoute } from './components/PublicRoute';
import { RootLayout } from './layouts/RootLayout';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { DashboardPage } from './pages/DashboardPage';
import { CSPage } from './pages/CSPage';
import { DrillPage } from './pages/DrillPage';
import { LanguagesPage } from './pages/LanguagesPage';
import { WritingPage } from './pages/WritingPage';
import { BodyweightPage } from './pages/BodyweightPage';
import ChessPage from './pages/ChessPage';
import { CalendarPage } from './pages/CalendarPage';
import { SettingsPage } from './pages/SettingsPage';
import PoseEditorPage from './pages/PoseEditorPage';
import AnimationQAPage from './pages/AnimationQAPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ErrorBoundary } from './components/ErrorBoundary';

export default function App() {
  return (
    <ErrorBoundary name="White Room Operating System">
      <BrowserRouter>
        <AuthProvider>
          <PreferencesProvider>
            <ToastProvider>
              <Routes>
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
                      <DrillPage />
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="languages"
                  element={
                    <ErrorBoundary name="Language Crucible">
                      <LanguagesPage />
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="writing"
                  element={
                    <ErrorBoundary name="French Writing Lab">
                      <WritingPage />
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="bodyweight"
                  element={
                    <ErrorBoundary name="Body Forge Calisthenics">
                      <BodyweightPage />
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="bodyweight/:tab"
                  element={
                    <ErrorBoundary name="Body Forge Calisthenics">
                      <BodyweightPage />
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="bodyweight/catalogue/:exerciseKey"
                  element={
                    <ErrorBoundary name="Body Forge Calisthenics">
                      <BodyweightPage />
                    </ErrorBoundary>
                  }
                />
                <Route
                  path="chess"
                  element={
                    <ErrorBoundary name="Chess Lab">
                      <ChessPage />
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
            </ToastProvider>
          </PreferencesProvider>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
