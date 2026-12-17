import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bell, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { VektarioIdentity } from '@/components/notifications/VektarioIdentity';

export function ProfileNotificationBell() {
  const { user } = useAuth(); const { lang, locale } = useI18n(); const ar = lang === 'ar'; const [open, setOpen] = useState(false);
  const query = useQuery({ queryKey: ['profile-notifications',user?.id], enabled: !!user, refetchInterval: 30000, queryFn: async () => {
    const { data, error } = await supabase.from('profile_notifications').select('id,title,body,read,created_at').order('created_at',{ ascending: false }).limit(50);
    if (error) throw error; return data;
  } });
  if (!user) return null;
  const unread = query.data?.filter(n => !n.read).length ?? 0;
  const markRead = async () => { const { error } = await supabase.from('profile_notifications').update({ read:true }).eq('user_id',user.id).eq('read',false); if (!error) void query.refetch(); };
  return <Popover open={open} onOpenChange={o => { setOpen(o); if (o) void query.refetch(); }}><PopoverTrigger asChild><Button variant="outline" className="relative" aria-label={ar ? 'إشعارات الملف الشخصي' : 'Profile notifications'}><Bell />{ar ? 'إشعارات الملف' : 'Profile notifications'}{unread > 0 && <span className="rounded-full bg-destructive px-1.5 text-xs text-destructive-foreground">{unread}</span>}</Button></PopoverTrigger><PopoverContent className="w-[min(24rem,calc(100vw-2rem))] bg-surface" align="end"><div className="flex items-center justify-between gap-2"><h2 className="text-sm font-bold">{ar ? 'إشعارات الملف الشخصي' : 'Profile notifications'}</h2><Button variant="ghost" size="sm" onClick={markRead}>{ar ? 'قراءة الكل' : 'Mark read'}</Button></div><div className="max-h-96 overflow-y-auto">{query.isPending ? <Loader2 className="mx-auto animate-spin" /> : query.isError ? <p role="alert">{ar ? 'تعذر تحميل الإشعارات' : 'Unable to load notifications'}</p> : query.data?.length ? query.data.map(n => <div key={n.id} className={`border-b border-border py-3 ${n.read ? '' : 'text-primary'}`}><VektarioIdentity className="mb-1" /><p className="text-sm font-bold">{n.title}</p><p className="mt-1 whitespace-pre-wrap break-words text-xs text-muted-foreground">{n.body}</p><p className="mt-1 text-xs text-muted-foreground">{new Date(n.created_at).toLocaleString(locale)}</p></div>) : <p className="py-6 text-sm text-muted-foreground">{ar ? 'لا توجد إشعارات إدارية بعد' : 'No administrative notifications yet'}</p>}</div></PopoverContent></Popover>;
}