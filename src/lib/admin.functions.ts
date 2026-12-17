/**
 * Admin console: the access check, the dashboard query and the action pipeline.
 *
 * Reconstructed from the live worker build (worker `vector`, deployed
 * 2026-12-06), module _ssr/admin.functions-BCw-bRyQ.mjs. The November baseline
 * already carried this file; the live version adds the `resource_delete`
 * action, allows an action with no notification destinations (a delete tells
 * nobody), and clears the stored files and the catalog cache once a resource
 * is removed.
 *
 * Every function is gated twice: the middleware proves the caller is signed in,
 * and the `is_vector_admin` RPC decides whether they are staff.
 */
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import type { ActionPreview, AdminDashboardData } from './admin';

const target = z.object({
  action: z.enum([
    'resource_accept',
    'resource_reject',
    'report_no_violation',
    'report_reject',
    'report_remove',
    'delete_post',
    'delete_comment',
    'account_suspend',
    'account_disable',
    'account_restore',
    'resource_delete',
  ]),
  type: z.enum(['resource', 'report', 'post', 'comment', 'profile']),
  id: z.string().min(1).max(200),
});

export const getAdminAccess = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.rpc('is_vector_admin');
    if (error) throw new Error('Unable to verify access');
    return Boolean(data);
  });

export const getAdminDashboard = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      period: z.enum(['today', 'week', 'month', 'year', 'all']),
      section: z.enum(['reports', 'resources', 'accounts', 'audit']),
      search: z.string().max(200),
      status: z.string().max(40),
      type: z.string().max(40),
      sort: z.enum(['newest', 'most']),
      offset: z.number().int().min(0),
    }),
  )
  .handler(async ({ context, data }) => {
    const { data: allowed, error: authError } = await context.supabase.rpc('is_vector_admin');
    if (authError || !allowed) throw new Error('Forbidden');
    const { data: result, error } = await context.supabase.rpc('admin_dashboard', {
      _period: data.period,
      _section: data.section,
      _search: data.search,
      _status: data.status,
      _type: data.type,
      _sort: data.sort,
      _offset: data.offset,
    });
    if (error) throw new Error('Unable to load administration');
    return result as unknown as AdminDashboardData;
  });

export const previewAdminAction = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(target)
  .handler(async ({ context, data }) => {
    const { data: allowed, error: authError } = await context.supabase.rpc('is_vector_admin');
    if (authError || !allowed) throw new Error('Forbidden');
    const { data: result, error } = await context.supabase.rpc('admin_action_preview', {
      _action: data.action,
      _type: data.type,
      _id: data.id,
    });
    if (error) throw new Error('Target unavailable or already processed');
    return result as unknown as ActionPreview;
  });

export const executeAdminAction = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    target.extend({
      requestId: z.string().uuid(),
      reason: z.string().trim().min(3).max(2000),
      recipientId: z.string().uuid(),
      destinations: z
        .array(z.enum(['profile', 'platform']))
        .min(0)
        .max(2)
        .refine((a) => new Set(a).size === a.length),
      title: z.string().trim().min(1).max(200),
      body: z.string().trim().min(1).max(4000),
    }),
  )
  .handler(async ({ context, data }) => {
    const { data: allowed, error: authError } = await context.supabase.rpc('is_vector_admin');
    if (authError || !allowed) throw new Error('Forbidden');

    // A delete notifies nobody; every other action has to tell someone.
    if (data.action !== 'resource_delete' && data.destinations.length < 1) {
      throw new Error('Invalid destinations');
    }

    // Collect the stored files first: after the delete the row is gone.
    let storagePaths: string[] = [];
    if (data.action === 'resource_delete' && data.type === 'resource') {
      const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
      const db = supabaseAdmin as unknown as { from(table: string): any };
      const { data: row } = await db
        .from('resources')
        .select('preview_path,resource_files(storage_path)')
        .eq('id', data.id)
        .maybeSingle();
      storagePaths = [
        row?.preview_path as string | null,
        ...((row?.resource_files ?? []) as { storage_path: string }[]).map((f) => f.storage_path),
      ].filter((p): p is string => !!p && !/^https:\/\//.test(p) && !/^gh:/.test(p));
    }

    const { data: result, error } = await context.supabase.rpc('admin_execute_action', {
      _request: data.requestId,
      _action: data.action,
      _type: data.type,
      _id: data.id,
      _reason: data.reason,
      _recipient: data.recipientId,
      _destinations: data.destinations,
      _title: data.title,
      _body: data.body,
    });
    if (error) throw new Error('Operation not saved. Refresh the target and retry.');

    const outcome = result as { success: boolean; duplicate: boolean; notifications: number };

    // A duplicate is a retry of an action already done, so nothing to clean up.
    if (data.type === 'resource' && !outcome.duplicate) {
      // Patch the one row into the cached catalog instead of dropping it: dropping it made
      // the next render re-read every published row to show the row that just changed.
      const { refreshCatalogRow } = await import('./resourceCatalog.functions');
      await refreshCatalogRow(data.id);
    }
    if (storagePaths.length && !outcome.duplicate) {
      const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
      await supabaseAdmin.storage.from('resources').remove(storagePaths);
    }
    return outcome;
  });
