import { describe, it, expect, vi, beforeEach } from 'vitest';
import { resolveParts } from './upload-parts.server';
import { dualAssetWriteEnabled } from './dual-assets.server';

import { partName } from './upload-parts';
const sliceName = (uid: string) => partName(uid, 'upload1', 0, 0);

describe('submitting slices under the dual-provider rule', () => {
  beforeEach(() => { vi.restoreAllMocks(); });

  it('refuses a slice that has no verified second copy', async () => {
    process.env['VK_DUAL_ASSET_WRITE'] = '1';
    expect(dualAssetWriteEnabled()).toBe(true);
    const gh = await import('./gh-release.server');
    vi.spyOn(gh, 'ghAssetInfo').mockResolvedValue({ id: 7, name: sliceName('user-1'), size: 10 });
    vi.spyOn(gh, 'svc').mockImplementation(async () => new Response('[]', { status: 200 }));
    const out = await resolveParts('user-1', JSON.stringify([{ name: 'a.zip', mime: 'application/zip', ids: [7] }]));
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.error).toMatch(/unverified slice/);
  });
});
