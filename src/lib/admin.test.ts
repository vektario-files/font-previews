import { describe, expect, it } from 'vitest';
import { notificationDraft, validDestinations, type ActionPreview } from './admin';
describe('administrative notification rules', () => {
  it('supports only the profile bell', () => expect(validDestinations(['profile'])).toBe(true));
  it('supports only the platform bell', () => expect(validDestinations(['platform'])).toBe(true));
  it('supports both independent bells', () => expect(validDestinations(['profile','platform'])).toBe(true));
  it('rejects duplicate delivery destinations', () => expect(validDestinations(['profile','profile'])).toBe(false));
  it('rejects mixing administrative events into the community bell', () => expect(validDestinations(['community'])).toBe(false));
  it('requires one destination', () => expect(validDestinations([])).toBe(false));
  it('uses the verified target without changing recipient identity', () => {
    const p: ActionPreview={recipientId:'owner-id',recipientName:'Owner',targetLabel:'Resource A',action:'resource_reject',targetType:'resource',targetId:'resource-a'};
    notificationDraft(p,'Invalid license','en'); expect(p.recipientId).toBe('owner-id');
  });
});