import { createFileRoute } from '@tanstack/react-router';
import { useEffect } from 'react';
import { useAuth } from '@/lib/auth';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
export const Route = createFileRoute('/auth')({ head: () => ({ meta: [{ title: 'تسجيل الدخول — Vektario' }, { name: 'description', content: 'تسجيل الدخول إلى حسابك الحالي في Vektario.' }, { property: 'og:title', content: 'تسجيل الدخول — Vektario' }, { property: 'og:description', content: 'الدخول إلى حساب Vektario.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }] }), component: AuthPage });
function AuthPage() {
  const { openAuth, user } = useAuth(); const { lang } = useI18n();
  useEffect(() => { if (!user) openAuth('login'); }, [user, openAuth]);
  return <div className="mx-auto max-w-md px-4 py-20 text-center"><h1 className="mb-6 text-2xl font-bold">{lang === 'ar' ? 'حساب Vektario' : 'Vektario account'}</h1><Button onClick={() => openAuth('login')}>{lang === 'ar' ? 'تسجيل الدخول' : 'Sign in'}</Button></div>;
}