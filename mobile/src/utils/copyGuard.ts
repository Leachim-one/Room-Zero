import { sanitizeMotivationTypography, findForbiddenDashes } from '@room-zero/shared';

export function cleanAppCopy(text: string): string {
  return sanitizeMotivationTypography(text || '');
}

export function assertCleanCopy(text: string): string[] {
  return findForbiddenDashes(text || '');
}
