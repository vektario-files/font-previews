import { useState } from 'react';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { supabase } from '@/integrations/supabase/client';
import { MoreHorizontal, Flag, Trash2, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { AdminActionDialog, type SelectedAction } from './AdminActionDialog';
import type { TargetType } from '@/lib/admin';

export function ContentTools({ type, id, onRemoved }: { type: Exclude<TargetType,'report'>; id: string; onRemoved?: () => void }) {
  const { isAdmin, requireAuth } = useAuth(); const { lang } = useI18n(); const ar = lang === 'ar';
  const [action, setAction] = useState<SelectedAction | null>(null); const [report, setReport] = useState(false);
  const [reason, setReason] = useState(''); const [details, setDetails] = useState(''); const [busy, setBusy] = useState(false);
  const submitReport = async () => {
    setBusy(true); const { error } = await supabase.rpc('submit_content_report', { _type: type, _id: id, _reason: reason, _details: details }); setBusy(false);
    if (error) { toast.error(ar ? 'تعذر إرسال البلاغ؛ قد يكون لديك بلاغ مفتوح لهذا المحتوى.' : 'Could not send report; you may already have an open report.'); return; }
    toast.success(ar ? 'تم إرسال البلاغ للمراجعة' : 'Report submitted for review'); setReport(false); setReason(''); setDetails('');
  };
  return <><DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={ar ? 'خيارات المحتوى' : 'Content options'}><MoreHorizontal /></Button></DropdownMenuTrigger><DropdownMenuContent align="end">
    <DropdownMenuItem onSelect={() => requireAuth(() => setReport(true))}><Flag className="me-2 h-4 w-4" />{ar ? 'إبلاغ' : 'Report'}</DropdownMenuItem>
    {isAdmin && (type === 'post' || type === 'comment') && <DropdownMenuItem className="text-destructive" onSelect={() => setAction({ action: type === 'post' ? 'delete_post' : 'delete_comment', type, id })}><Trash2 className="me-2 h-4 w-4" />{ar ? 'حذف إداري مع سبب' : 'Moderate with reason'}</DropdownMenuItem>}
  </DropdownMenuContent></DropdownMenu>
  <AdminActionDialog selected={action} onClose={() => setAction(null)} onSuccess={onRemoved} />
  <Dialog open={report} onOpenChange={setReport}><DialogContent className="bg-surface"><DialogTitle>{ar ? 'إبلاغ عن المحتوى' : 'Report content'}</DialogTitle><label className="text-sm">{ar ? 'سبب البلاغ' : 'Report reason'}<input aria-label={ar ? 'سبب البلاغ' : 'Report reason'} className="input mt-1 w-full" value={reason} maxLength={200} onChange={e => setReason(e.target.value)} /></label><label className="text-sm">{ar ? 'تفاصيل إضافية' : 'Additional details'}<textarea className="input mt-1 min-h-24 w-full" value={details} maxLength={2000} onChange={e => setDetails(e.target.value)} /></label><Button disabled={busy || reason.trim().length < 3} onClick={submitReport}>{busy && <Loader2 className="animate-spin" />}{ar ? 'إرسال البلاغ' : 'Submit report'}</Button></DialogContent></Dialog>
  </>;
}