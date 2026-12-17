import { useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import type { Resource } from '@/lib/resourceCatalog.functions';
import { useResourceStats } from '@/lib/resourceStats';

type ResFile = NonNullable<Resource['files']>[number];

export function ResourceDownload({ resource: r }: { resource: Resource }) {
  const { requireAuth } = useAuth();
  const { lang } = useI18n();
  const ar = lang === 'ar';
  const [busy, setBusy] = useState<string | null>(null);
  const { recordDownload } = useResourceStats();

  const files = r.files ?? [];
  /* A prompt ships as a TXT and a PDF of the same text. Those get one button
     each, so the visitor picks the format instead of being handed both files. */
  const txtFiles = files.filter((f) => /\.txt$/i.test(f.name));
  const pdfFiles = files.filter((f) => /\.pdf$/i.test(f.name));
  const isFormatPair =
    txtFiles.length > 0 && pdfFiles.length > 0 && txtFiles.length + pdfFiles.length === files.length;

  /* The button name follows the files the resource carries, never its type
     label: a resource holding one format says which format it is. A mixed set
     that is not a TXT+PDF pair has no single name, so it stays generic. */
  const extOf = (name: string) => {
    const m = /\.([A-Za-z0-9]{1,6})$/.exec(name);
    return m ? m[1].toUpperCase() : "";
  };
  const exts = [...new Set(files.map((f) => extOf(f.name)).filter(Boolean))];
  const singleFormat = !isFormatPair && exts.length === 1 ? exts[0] : "";

  const run = async (list: ResFile[], key: string) => {
    if (!requireAuth()) return;
    setBusy(key);
    try {
      // The files live on GitHub release assets (gh:<id>), so a Supabase signed
      // URL cannot reach them: it answered 404 NoSuchKey and the button did
      // nothing. /api/resource-download resolves the file server-side and streams
      // it back under its own name.
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token ?? '';
      if (!token) throw new Error('login');
      if (!list.length) throw new Error('empty');
      for (const f of list) {
        const res = await fetch('/api/resource-download?id=' + encodeURIComponent(f.id), {
          headers: { authorization: 'Bearer ' + token },
        });
        if (!res.ok) {
          // A file whose only copy is on the suspended GitHub account answers
          // 503 with a code we can name. Everything else keeps the old message,
          // so a genuine permission problem is never reported as "temporarily".
          let code = '';
          try {
            const j = (await res.clone().json()) as { code?: string } | null;
            code = String(j?.code ?? '');
          } catch {
            code = '';
          }
          throw new Error(code === 'temporarily_unavailable' || res.status === 503 ? 'unavailable' : 'dl ' + res.status);
        }
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = f.name;
        a.rel = 'noopener';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 120000);
      }
      recordDownload(r.id);
    } catch (e) {
      const gone = e instanceof Error && e.message === 'unavailable';
      toast.error(
        gone
          ? ar
            ? 'الملف غير متاح مؤقتاً'
            : 'File temporarily unavailable'
          : ar
            ? 'الملفات غير متاحة أو ليس لديك صلاحية التنزيل'
            : 'Files unavailable or download access denied',
      );
    } finally {
      setBusy(null);
    }
  };

  if (isFormatPair) {
    return (
      <div className="grid w-full grid-cols-2 gap-2">
        <Button disabled={!!busy} onClick={() => void run(txtFiles, 'txt')}>
          {busy === 'txt' ? <Loader2 className="animate-spin" /> : <Download />}
          TXT
        </Button>
        <Button disabled={!!busy} onClick={() => void run(pdfFiles, 'pdf')}>
          {busy === 'pdf' ? <Loader2 className="animate-spin" /> : <Download />}
          PDF
        </Button>
      </div>
    );
  }

  return (
    <Button className="w-full" disabled={!!busy || !files.length} onClick={() => void run(files, 'all')}>
      {busy ? <Loader2 className="animate-spin" /> : <Download />}
      {singleFormat
        ? ar
          ? `تحميل ${singleFormat}`
          : `Download ${singleFormat}`
        : ar
          ? 'تحميل المورد'
          : 'Download resource'}
    </Button>
  );
}
