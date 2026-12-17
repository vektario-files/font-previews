import { useEffect, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { useI18n } from '@/lib/i18n';
import { ACTION_LABELS, notificationDraft, validDestinations, type ActionPreview, type AdminAction, type NotificationDestination, type TargetType } from '@/lib/admin';
import { previewAdminAction, executeAdminAction } from '@/lib/admin.functions';

export type SelectedAction = { action: AdminAction; type: TargetType; id: string };
export function AdminActionDialog({ selected, onClose, onSuccess }: { selected: SelectedAction | null; onClose: () => void; onSuccess?: () => void }) {
  const { lang } = useI18n(); const ar = lang === 'ar'; const qc = useQueryClient();
  const previewFn = useServerFn(previewAdminAction); const execute = useServerFn(executeAdminAction);
  const [preview, setPreview] = useState<ActionPreview | null>(null); const [reason, setReason] = useState('');
  const [title, setTitle] = useState(''); const [body, setBody] = useState(''); const [custom, setCustom] = useState(false);
  const [destinations, setDestinations] = useState<NotificationDestination[]>(['profile']);
  const [requestId, setRequestId] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  useEffect(() => {
    setPreview(null); setReason(''); setCustom(false); setError(''); setDestinations(['profile']); setRequestId(crypto.randomUUID());
    if (!selected) return; let live = true;
    previewFn({ data: selected }).then(p => { if (live) setPreview(p); }).catch(() => { if (live) setError(ar ? 'المحتوى غير متاح أو تمت معالجته.' : 'Target unavailable or already processed.'); });
    return () => { live = false; };
  }, [selected, previewFn, ar]);
  useEffect(() => { if (preview && !custom) { const draft = notificationDraft(preview, reason, lang); setTitle(draft.title); setBody(draft.body); } }, [preview, reason, lang, custom]);
  const submit = async () => {
    if (!selected || !preview || !validDestinations(destinations)) return;
    setBusy(true); setError('');
    try {
      const result = await execute({ data: { ...selected, requestId, reason, recipientId: preview.recipientId, destinations, title, body } });
      if (!result.success) throw new Error();
      toast.success(ar ? `تم حفظ الإجراء والإشعار (${result.notifications})${result.duplicate ? ' — المحاولة السابقة محفوظة' : ''}` : `Action and ${result.notifications} notification(s) saved${result.duplicate ? ' — previous attempt already saved' : ''}`);
      await qc.invalidateQueries(); onSuccess?.(); onClose();
    } catch { setError(ar ? 'لم يتم حفظ الإجراء والإشعار. حدّث المحتوى أو أعد المحاولة؛ لن يتكرر الإرسال.' : 'Action and notification not saved. Refresh or retry; delivery will not be duplicated.'); }
    finally { setBusy(false); }
  };
  return <Dialog open={!!selected} onOpenChange={o => { if (!o && !busy) onClose(); }}><DialogContent className="admin-dashboard w-[calc(100%-2rem)] max-h-[90dvh] max-w-lg overflow-y-auto bg-surface p-4 sm:p-6">
    <DialogTitle className="flex items-center gap-2 pe-6 leading-relaxed"><ShieldCheck className="shrink-0 text-primary" />{selected ? ACTION_LABELS[selected.action][lang] : ''}</DialogTitle>
    <DialogDescription className="leading-relaxed">{ar ? 'راجع السبب والمستلم والرسالة قبل تأكيد الإجراء.' : 'Review the reason, recipient and message before confirming.'}</DialogDescription>
    {!preview && !error ? <Loader2 className="mx-auto animate-spin text-primary" /> : preview && <div className="space-y-4">
      <div className="border-s-2 border-primary ps-3 text-sm"><p className="break-words font-semibold">{preview.targetLabel}</p><p className="mt-2 text-muted-foreground">{ar ? 'المستلم' : 'Recipient'}: {preview.recipientName}</p><p dir="ltr" className="break-all text-xs text-muted-foreground">{preview.recipientId}</p></div>
      <label className="block space-y-1 text-sm">{ar ? 'سبب القرار (مطلوب)' : 'Reason (required)'}<textarea aria-label={ar ? 'سبب القرار' : 'Decision reason'} className="input min-h-20 w-full" maxLength={2000} value={reason} onChange={e => setReason(e.target.value)} /></label>
      <fieldset className="space-y-2"><legend className="mb-2 text-sm font-bold">{ar ? 'مكان وصول الإشعار' : 'Notification destination'}</legend>{(['profile','platform'] as const).map(d => <label key={d} className="flex items-center gap-2 text-sm"><Checkbox checked={destinations.includes(d)} onCheckedChange={on => setDestinations(old => on ? [...old.filter(x => x !== d), d] : old.filter(x => x !== d))} />{d === 'profile' ? (ar ? 'جرس إشعارات الملف الشخصي' : 'Profile notification bell') : (ar ? 'جرس إشعارات المنصة' : 'Platform notification bell')}</label>)}</fieldset>
      <label className="block space-y-1 text-sm">{ar ? 'عنوان الإشعار' : 'Notification title'}<input className="input w-full" value={title} maxLength={200} onChange={e => { setCustom(true); setTitle(e.target.value); }} /></label>
      <label className="block space-y-1 text-sm">{ar ? 'نص الإشعار' : 'Notification message'}<textarea aria-label={ar ? 'نص الإشعار' : 'Notification message'} className="input min-h-24 w-full" value={body} maxLength={4000} onChange={e => { setCustom(true); setBody(e.target.value); }} /></label>
      <div className="flex flex-wrap justify-end gap-2"><Button variant="outline" disabled={busy} onClick={onClose}>{ar ? 'إلغاء' : 'Cancel'}</Button><Button className="h-auto min-h-10 max-w-full whitespace-normal py-2 leading-relaxed" variant={selected?.action === 'resource_accept' || selected?.action === 'account_restore' ? 'default' : 'destructive'} disabled={busy || reason.trim().length < 3 || !title.trim() || !body.trim() || !validDestinations(destinations)} onClick={submit}>{busy && <Loader2 className="animate-spin" />}{ar ? 'تأكيد الإجراء والإشعار' : 'Confirm action and notification'}</Button></div>
    </div>}{error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </DialogContent></Dialog>;
}