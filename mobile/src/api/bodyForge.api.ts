import { apiRequest } from './auth.api';

export type MuscleGroup = 'chest' | 'back' | 'legs' | 'shoulders' | 'arms' | 'core';

export interface WorkoutSetEntry {
  setNumber: number;
  targetReps: number;
  actualReps: number;
  targetHoldSec: number;
  actualHoldSec: number;
  rpe: number;
  completed: boolean;
}

export interface GeneratedExercise {
  exerciseId?: string;
  exerciseKey: string;
  name: string;
  muscleGroup: string;
  tier?: string;
  isIsometric: boolean;
  defaultRestSec?: number;
  coachPrescription?: {
    targetReps?: number;
    targetHoldSec?: number;
    reason?: string;
  };
  sets: WorkoutSetEntry[];
}

export interface GeneratedWorkoutSession {
  muscleGroup: string;
  programName: string;
  exercises: GeneratedExercise[];
}

export interface CardioRunPayload {
  startedAt: string;
  endedAt: string;
  movingTimeSec: number;
  elapsedTimeSec: number;
  distanceMeters: number;
  avgPaceSecPerKm: number;
  mode: 'loop' | 'out-and-back' | 'custom' | 'free';
  track: Array<{ lat: number; lng: number; timestamp: number }>;
  splits?: Array<{ km: number; splitTimeSec: number; splitPaceSecPerKm: number }>;
  completed?: boolean;
}

export function fetchBodyForgeSchedule() {
  return apiRequest<Record<string, unknown>>('/bodyweight/schedule');
}

export function generateBodyForgeSession(muscleGroup: MuscleGroup = 'chest') {
  return apiRequest<GeneratedWorkoutSession>(
    `/bodyweight/session/generate?muscleGroup=${encodeURIComponent(muscleGroup)}`
  );
}

export function swapBodyForgeExercise(exerciseKey: string, direction: 'easier' | 'harder') {
  return apiRequest<GeneratedExercise>('/bodyweight/session/swap', {
    method: 'POST',
    body: { exerciseKey, direction },
  });
}

export function submitBodyForgeSession(
  payload: {
    muscleGroup: string;
    programName: string;
    durationMin: number;
    exercises: Array<{
      exerciseId?: string;
      exerciseKey: string;
      name: string;
      muscleGroup: string;
      isIsometric: boolean;
      sets: WorkoutSetEntry[];
    }>;
    overallRPE: number;
    notes?: string;
    rpeMode?: 'quick' | 'detailed';
  },
  idempotencyKey?: string
) {
  return apiRequest('/bodyweight/session/submit', {
    method: 'POST',
    body: payload,
    idempotencyKey,
  });
}

export function fetchBodyForgeStats() {
  return apiRequest<{
    totalSessions?: number;
    streak?: number;
    weeklyVolume?: Record<string, number>;
    personalRecords?: Array<Record<string, unknown>>;
    recentSessions?: Array<Record<string, unknown>>;
  }>('/bodyweight/stats');
}

export function fetchBodyForgeProgression() {
  return apiRequest<Record<string, unknown>>('/bodyweight/progression');
}

export function recordCardioRun(payload: CardioRunPayload, idempotencyKey?: string) {
  return apiRequest('/cardio/runs', {
    method: 'POST',
    body: payload,
    idempotencyKey,
  });
}

export function fetchCardioRuns() {
  return apiRequest<Array<Record<string, unknown>>>('/cardio/runs');
}

export function fetchCardioPersonalBests() {
  return apiRequest<Record<string, unknown>>('/cardio/bests');
}
