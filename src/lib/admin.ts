export type AdminAction = 'resource_accept' | 'resource_reject' | 'report_no_violation' | 'report_reject' | 'report_remove' | 'delete_post' | 'delete_comment' | 'account_suspend' | 'account_disable' | 'account_restore';
export type TargetType = 'resource' | 'report' | 'post' | 'comment' | 'profile';
export type NotificationDestination = 'profile' | 'platform';
export type ActionPreview = { recipientId: string; recipientName: string; targetLabel: string; action: AdminAction; targetType: TargetType; targetId: string };
export const ACTION_LABELS: Record<AdminAction, { ar: string; en: string }> = {
  resource_accept: { ar: 'قبول المورد', en: 'Approve resource' }, resource_reject: { ar: 'رفض المورد', en: 'Reject resource' },
  report_no_violation: { ar: 'لا توجد مخالفة', en: 'No violation' }, report_reject: { ar: 'رفض البلاغ', en: 'Reject report' }, report_remove: { ar: 'إزالة المحتوى المُبلّغ عنه', en: 'Remove reported content' },
  delete_post: { ar: 'حذف المنشور', en: 'Delete post' }, delete_comment: { ar: 'حذف التعليق', en: 'Delete comment' },
  account_suspend: { ar: 'حظر الحساب', en: 'Suspend account' }, account_disable: { ar: 'تعطيل الحساب', en: 'Disable account' }, account_restore: { ar: 'إعادة تفعيل الحساب', en: 'Restore account' },
};
export function notificationDraft(preview: ActionPreview, reason: string, lang: 'ar' | 'en') {
  const title = ACTION_LABELS[preview.action][lang];
  const body = lang === 'ar' ? `${title}: «${preview.targetLabel}». السبب: ${reason.trim()}` : `${title}: “${preview.targetLabel}”. Reason: ${reason.trim()}`;
  return { title, body };
}
export function validDestinations(items: string[]): items is NotificationDestination[] {
  return items.length >= 1 && items.length <= 2 && new Set(items).size === items.length && items.every(i => i === 'profile' || i === 'platform');
}
export type ResourceFile = { id?: string; name: string; storage_path: string; size_bytes: number; mime: string };
export type AdminRow = {
  id: string; title?: string; display_name?: string; owner_name?: string; reporter_name?: string;
  owner_id?: string; reporter_id?: string; target_owner_id?: string; recipient_id?: string; recipient_name?: string;
  target_type?: TargetType; target_id?: string; target_label?: string; content_link_id?: string;
  reason?: string; details?: string; resolution_reason?: string; review_reason?: string; status?: string;
  created_at: string; report_count?: number; action?: AdminAction; destinations?: NotificationDestination[];
  notification_title?: string; notification_body?: string; result?: string; files?: ResourceFile[] | null; preview_path?: string | null;
  category?: string; type?: string;
};
export type AdminDashboardData = { stats: { visitors: number; accounts: number; completed: number; posts: number; reports: number; pending: number; timezone: string }; items: AdminRow[]; total: number; startAt: string };