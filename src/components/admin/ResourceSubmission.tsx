/**
 * Public upload path: the "رفع مورد" dialog on the library page.
 *
 * Reconstructed from the live worker build (worker `vector`, deployed
 * 2026-12-06), module _ssr/library.index-DkmN2pFN.mjs, where this component is
 * inlined into the library page chunk.
 *
 * Files go to POST /api/resource-submit, the same handler shape the admin
 * console uses: the row is inserted as `pending`, then the cover and every file
 * are uploaded as assets on the `resources` release of the private GitHub repo,
 * and the rows that point at them are written. The preview image is optional on
 * this form. If any step fails, the handler takes the assets, the file rows and
 * the resource row back out, so a failed submission leaves nothing behind.
 *
 * A submission is pending until an admin accepts it; the dialog also lists the
 * uploader's own submissions with their review status and, when rejected, the
 * reason.
 */
import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CircleAlert,
  CircleCheck,
  CircleX,
  Clock,
  CloudUpload,
  FileText,
  ImagePlus,
  LoaderCircle,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { profileGate, useMyProfileQuery, useSocialGuard } from "@/lib/profile";
import { CATEGORIES, CATEGORY_AR } from "@/lib/resources";

const MAX_FILE = 250 * 1024 * 1024; // 250 MB per file
// A request body over 100 MB is refused by Cloudflare before our code runs, so
// anything above this is cut into slices and sent one request per slice.
const PART = 85 * 1024 * 1024;
const MAX_PREVIEW = 20 * 1024 * 1024; // images are capped at 20 MB across the platform
const MAX_FILES = 20;
const PREVIEW_TYPES = ["image/jpeg", "image/png", "image/webp"];

function fmtSize(n: number): string {
  if (n >= 1_048_576) return `${(n / 1024 / 1024).toFixed(n >= 10_485_760 ? 0 : 1)} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
}

const extOf = (name: string): string =>
  name.includes(".") ? name.split(".").pop()!.toUpperCase().slice(0, 12) : "";

export function ResourceSubmission() {
  const { user } = useAuth();
  const guard = useSocialGuard();
  const { data: myProfile } = useMyProfileQuery();
  const { lang } = useI18n();
  const ar = lang === "ar";
  const qc = useQueryClient();

  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<string>(CATEGORIES[0]);
  const [type, setType] = useState("");
  const [description, setDescription] = useState("");
  const [txtFile, setTxtFile] = useState<File | null>(null);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [extras, setExtras] = useState<File[]>([]);
  const [preview, setPreview] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const txtRef = useRef<HTMLInputElement>(null);
  const pdfRef = useRef<HTMLInputElement>(null);
  const prevRef = useRef<HTMLInputElement>(null);

  const own = useQuery({
    queryKey: ["my-resource-submissions", user?.id],
    enabled: !!user && open,
    queryFn: async () => {
      if (!user) return [];
      const { data, error } = await supabase
        .from("resources")
        .select("id,title,status,review_reason")
        .eq("owner_id", user.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  // One size check for every path into the form, so a file picked through a
  // labelled slot is judged by the same rules as one dropped in the box.
  const fileProblem = (f: File): string | null => {
    if (!f.size) return ar ? `${f.name}: الملف فارغ` : `${f.name}: file is empty`;
    if (f.size > MAX_FILE)
      return ar
        ? `${f.name}: أكبر من ٢٥٠ ميجابايت (${fmtSize(f.size)})`
        : `${f.name}: over 250 MB (${fmtSize(f.size)})`;
    return null;
  };

  // The two prompt slots. Either file alone is a valid submission, so neither is
  // required; picking one never clears the other.
  const pickSlot = (kind: "TXT" | "PDF", f: File) => {
    const problem = fileProblem(f);
    if (problem) {
      setErrors([problem]);
      return;
    }
    setErrors([]);
    if (kind === "TXT") setTxtFile(f);
    else setPdfFile(f);
    if (!title) setTitle(f.name.replace(/\.[^.]+$/, "").slice(0, 200));
    if (!type) setType(kind);
  };

  const addFiles = (list: FileList) => {
    const incoming = Array.from(list);
    const errs: string[] = [];
    const ok: File[] = [];
    for (const f of incoming) {
      const problem = fileProblem(f);
      if (problem) errs.push(problem);
      else ok.push(f);
    }

    const merged = [...files, ...ok];
    if (merged.length > MAX_FILES) {
      errs.push(ar ? `الحد الأقصى ${MAX_FILES} ملف` : `Maximum ${MAX_FILES} files`);
    }
    const next = merged.slice(0, MAX_FILES);

    setExtras(next.filter((f) => f !== txtFile && f !== pdfFile));
    setErrors(errs);
    // Fill the name and format from the first file when the user has not typed them.
    if (!type && next[0]) setType(extOf(next[0].name));
    if (!title && next[0]) setTitle(next[0].name.replace(/\.[^.]+$/, "").slice(0, 200));
  };

  const pickPreview = (f: File | null) => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (!f) {
      setPreview(null);
      setPreviewUrl(null);
      return;
    }
    if (!PREVIEW_TYPES.includes(f.type) || f.size > MAX_PREVIEW) {
      setErrors([
        ar
          ? "صورة المعاينة لازم تكون JPG أو PNG أو WebP وأقل من ٢٠ ميجابايت"
          : "Preview must be JPG, PNG or WebP and under 20 MB",
      ]);
      return;
    }
    setPreview(f);
    setPreviewUrl(URL.createObjectURL(f));
  };

  const reset = () => {
    setTitle("");
    setType("");
    setDescription("");
    setTxtFile(null);
    setPdfFile(null);
    setExtras([]);
    setErrors([]);
    setDone(0);
    pickPreview(null);
  };

  // The TXT and PDF slots come first so a prompt pair derives its format from the
  // TXT, then anything else the submitter added.
  const files = [txtFile, pdfFile, ...extras].filter((f): f is File => !!f);
  const totalBytes = files.reduce((n, f) => n + f.size, 0);
  const canSubmit = !busy && title.trim().length > 0 && type.trim().length > 0 && files.length > 0;

  const submit = async () => {
    if (!user || !guard() || !files.length) return;
    setBusy(true);
    setDone(0);
    setErrors([]);

    try {
      const { data: session } = await supabase.auth.getSession();
      const token = session.session?.access_token;
      if (!token) throw new Error("no session");

      // Big files go up first, one slice per request, and the ids are handed to
      // the submit handler in `parts`; small ones ride along in the form.
      const big = files.filter((f) => f.size > PART);
      const small = files.filter((f) => f.size <= PART);
      const uploadId = Math.random().toString(36).slice(2, 12);
      const sliced: { name: string; mime: string; ids: number[] }[] = [];
      const sentIds: number[] = [];
      try {
        for (let fi = 0; fi < big.length; fi++) {
          const file = big[fi];
          const ids: number[] = [];
          const count = Math.ceil(file.size / PART);
          for (let i = 0; i < count; i++) {
            const blob = file.slice(i * PART, Math.min(file.size, (i + 1) * PART));
            const res = await fetch("/api/upload-slice", {
              method: "POST",
              headers: {
                authorization: "Bearer " + token,
                "content-type": "application/octet-stream",
                "x-vk-upload": uploadId,
                "x-vk-file": String(fi),
                "x-vk-part": String(i),
                "x-vk-mime": file.type || "application/octet-stream",
              },
              body: blob,
            });
            if (!res.ok) throw new Error("slice " + res.status);
            const j = (await res.json()) as { asset_id?: number };
            if (!j?.asset_id) throw new Error("slice empty");
            ids.push(j.asset_id);
            sentIds.push(j.asset_id);
            setDone(Math.round(((fi + (i + 1) / count) / files.length) * files.length));
          }
          sliced.push({ name: file.name, mime: file.type || "application/octet-stream", ids });
        }
      } catch (e) {
        // Leave nothing behind: the slices already stored are taken back out.
        if (sentIds.length) {
          await fetch("/api/upload-slice?ids=" + sentIds.join(","), {
            method: "DELETE",
            headers: { authorization: "Bearer " + token },
          }).catch(() => {});
        }
        throw e;
      }

      // One request to the same handler the console uses, so the file lands on
      // the `resources` release as a pending row instead of in storage.
      const form = new FormData();
      form.set("title", title.trim());
      form.set("category", category);
      form.set("type", type.trim());
      form.set("description_ar", ar ? description : "");
      form.set("description_en", ar ? "" : description);
      for (const f of small) form.append("files", f);
      if (sliced.length) form.set("parts", JSON.stringify(sliced));
      if (preview) form.set("cover", preview);

      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", "/api/resource-submit");
        xhr.setRequestHeader("authorization", "Bearer " + token);
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) setDone(Math.round((e.loaded / e.total) * files.length));
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) resolve();
          else reject(new Error("submit " + xhr.status));
        };
        xhr.onerror = () => reject(new Error("network"));
        xhr.send(form);
      });

      toast.success(ar ? "تم إرسال المورد للمراجعة" : "Resource submitted for review");
      reset();
      await qc.invalidateQueries({ queryKey: ["my-resource-submissions"] });
    } catch (e) {
      // Say what actually failed. The old text blamed a size limit for every
      // failure, including a refused request or a lost session.
      const msg = e instanceof Error ? e.message : "";
      const code = /^(submit|dl|slice) (\d+)$/.exec(msg)?.[2];
      toast.error(
        ar
          ? `تعذر إرسال المورد${code ? ` (خطأ ${code})` : ""}. جرّب تاني، ولو فضل الخطأ راجع حجم الملفات.`
          : `Submission failed${code ? ` (HTTP ${code})` : ""}. Try again; if it keeps failing, check the file sizes.`,
      );
    } finally {
      setBusy(false);
    }
  };

  const label = "mb-1.5 block text-xs font-bold text-muted-foreground";

  const statusBadge = (s: string) =>
    s === "published"
      ? {
          t: ar ? "منشور" : "Published",
          c: "border-emerald-500/40 bg-emerald-500/10 text-emerald-400",
          I: CircleCheck,
        }
      : s === "pending"
        ? {
            t: ar ? "قيد المراجعة" : "Pending",
            c: "border-amber-500/40 bg-amber-500/10 text-amber-400",
            I: Clock,
          }
        : {
            t: ar ? "مرفوض" : "Rejected",
            c: "border-destructive/40 bg-destructive/10 text-destructive",
            I: CircleX,
          };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          // Every press must end in something visible. The guard opens the
          // sign-in dialog when signed out and the profile gate when the profile
          // is incomplete; a stale session used to fall through in silence.
          const handled = guard(() => setOpen(true));
          if (handled || !user) return;
          if (!myProfile?.profile_completed) {
            profileGate.open();
            return;
          }
          toast.error(
            ar ? "الجلسة انتهت. سجّل دخولك تاني وجرّب تاني." : "Your session expired. Sign in again and retry.",
          );
        }}
        className="inline-flex h-9 min-w-[112px] items-center justify-center gap-1.5 rounded-xl border border-primary/50 bg-gradient-to-br from-primary/25 to-cyan/15 px-3 text-xs font-bold text-foreground transition hover:border-primary"
      >
        <CloudUpload className="h-4 w-4 text-primary" />
        {ar ? "رفع مورد" : "Upload resource"}
      </button>

      <Dialog
        open={open}
        onOpenChange={(o) => {
          if (!busy) setOpen(o);
        }}
      >
        <DialogContent className="max-h-[92dvh] max-w-2xl overflow-y-auto bg-surface">
          <DialogTitle className="text-xl font-extrabold">
            {ar ? "ارفع مورد جديد" : "Upload a new resource"}
          </DialogTitle>
          <DialogDescription>
            {ar
              ? "المورد بيتراجع من الإدارة قبل ما يظهر في المكتبة. الحد الأقصى ٢٥٠ ميجابايت للملف، و٢٠ ميجابايت لصورة المعاينة."
              : "Resources are reviewed before they appear in the library. Maximum 250 MB per file, 20 MB for the preview image."}
          </DialogDescription>

          <div className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-extrabold">{ar ? "الملفات" : "Files"}</span>
            <span className="text-[11px] text-muted-foreground">
              {ar ? `حتى ${MAX_FILES} ملف` : `Up to ${MAX_FILES} files`}
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {[
              {
                kind: "TXT" as const,
                file: txtFile,
                set: setTxtFile,
                ref: txtRef,
                accept: ".txt,text/plain",
                title: ar ? "ملف TXT — النص" : "TXT file (the text)",
                hint: ar ? "نص المورد بصيغة txt" : "The resource text, as .txt",
              },
              {
                kind: "PDF" as const,
                file: pdfFile,
                set: setPdfFile,
                ref: pdfRef,
                accept: ".pdf,application/pdf",
                title: ar ? "ملف PDF" : "PDF file",
                hint: ar ? "نفس المحتوى بصيغة pdf" : "The same content, as .pdf",
              },
            ].map((slot) => (
              <div
                key={slot.kind}
                className="rounded-2xl border border-border/70 bg-surface-2/30 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold">{slot.title}</span>
                  <span className="shrink-0 rounded-md border border-primary/40 bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                    {slot.kind}
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-5 text-muted-foreground">{slot.hint}</p>
                {slot.file ? (
                  <div className="mt-2 flex items-center gap-2 rounded-lg border border-border/60 bg-surface/60 px-2 py-1.5 text-xs">
                    <FileText className="h-3.5 w-3.5 shrink-0 text-cyan" />
                    <span className="min-w-0 flex-1 truncate font-semibold">{slot.file.name}</span>
                    <span className="shrink-0 text-muted-foreground" dir="ltr">
                      {fmtSize(slot.file.size)}
                    </span>
                    {!busy && (
                      <button
                        type="button"
                        aria-label={ar ? "إزالة الملف" : "Remove file"}
                        onClick={() => slot.set(null)}
                        className="grid h-6 w-6 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => slot.ref.current?.click()}
                    className="mt-2 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-primary/50 bg-primary/5 text-xs font-bold text-primary hover:bg-primary/15 disabled:opacity-50"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {ar ? `اختر ملف ${slot.kind}` : `Choose ${slot.kind} file`}
                  </button>
                )}
                <input
                  ref={slot.ref}
                  aria-label={ar ? `ملف ${slot.kind}` : `${slot.kind} file`}
                  type="file"
                  accept={slot.accept}
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null;
                    e.target.value = "";
                    if (f) pickSlot(slot.kind, f);
                  }}
                />
              </div>
            ))}
          </div>
          <p className="text-[11px] text-muted-foreground">
            {ar
              ? "ملف واحد من الاتنين كفاية. ارفع اللي عندك وهنستقبل الباقي."
              : "One of the two is enough. Send whichever you have."}
          </p>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              if (!busy) addFiles(e.dataTransfer.files);
            }}
            className={`rounded-2xl border-2 border-dashed p-4 text-center transition ${
              drag ? "border-primary bg-primary/10" : "border-border/70 bg-surface-2/30"
            }`}
          >
            <p className="text-sm font-bold">
              {ar ? "ملفات إضافية (اختياري)" : "Other files (optional)"}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {ar
                ? "مصادر، معاينات، أي حاجة تانية. كل ملف حتى ٢٥٠ ميجابايت."
                : "Sources, previews, anything else. Each file up to 250 MB."}
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() => fileRef.current?.click()}
              className="mt-2 inline-flex h-8 items-center gap-2 rounded-lg border border-primary/50 bg-primary/10 px-3 text-xs font-bold text-primary hover:bg-primary/20 disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              {ar ? "اختر ملفات" : "Choose files"}
            </button>
            <input
              ref={fileRef}
              aria-label={ar ? "ملفات إضافية" : "Other files"}
              type="file"
              multiple
              hidden
              onChange={(e) => {
                if (e.target.files) addFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </div>

          {errors.length > 0 && (
            <div
              role="alert"
              className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive"
            >
              {errors.map((e, i) => (
                <p key={i} className="flex items-start gap-1.5">
                  <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  {e}
                </p>
              ))}
            </div>
          )}

          {files.length > 0 && (
            <div className="rounded-xl border border-border/60">
              <div className="flex items-center justify-between border-b border-border/60 px-3 py-2 text-xs font-bold">
                <span>{ar ? `${files.length} ملف` : `${files.length} file(s)`}</span>
                <span className="text-muted-foreground" dir="ltr">
                  {fmtSize(totalBytes)}
                </span>
              </div>
              <ul className="max-h-44 divide-y divide-border/50 overflow-y-auto">
                {files.map((f, i) => (
                  <li
                    key={`${f.name}-${i}`}
                    className="flex items-center gap-2.5 px-3 py-2 text-xs"
                  >
                    {busy && done > i ? (
                      <CircleCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                    ) : busy && done === i ? (
                      <LoaderCircle className="h-4 w-4 shrink-0 animate-spin text-primary" />
                    ) : (
                      <FileText className="h-4 w-4 shrink-0 text-cyan" />
                    )}
                    <span className="shrink-0 rounded-md border border-primary/40 bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                      {f === txtFile ? "TXT" : f === pdfFile ? "PDF" : extOf(f.name)}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-semibold">{f.name}</span>
                    <span className="shrink-0 text-muted-foreground" dir="ltr">
                      {fmtSize(f.size)}
                    </span>
                    {!busy && (
                      <button
                        type="button"
                        aria-label={ar ? "إزالة الملف" : "Remove file"}
                        onClick={() => {
                          if (f === txtFile) setTxtFile(null);
                          else if (f === pdfFile) setPdfFile(null);
                          else setExtras((old) => old.filter((x) => x !== f));
                        }}
                        className="grid h-6 w-6 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-[1fr_9rem]">
            <label className="block">
              <span className={label}>{ar ? "اسم المورد" : "Resource name"}</span>
              <input
                className="input w-full"
                maxLength={200}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            <label className="block">
              <span className={label}>{ar ? "الامتداد" : "Format"}</span>
              <input
                className="input w-full"
                dir="ltr"
                placeholder={ar ? "PSD / AI / ZIP" : "PSD / AI / ZIP"}
                maxLength={20}
                value={type}
                onChange={(e) => setType(e.target.value)}
              />
            </label>
          </div>

          <div>
            <span className={label}>{ar ? "التصنيف" : "Category"}</span>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={category === c}
                  onClick={() => setCategory(c)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                    category === c
                      ? "border-primary/60 bg-primary/15 text-primary"
                      : "border-border/60 bg-surface/40 text-muted-foreground hover:bg-accent"
                  }`}
                >
                  {ar ? CATEGORY_AR[c] : c}
                </button>
              ))}
            </div>
          </div>

          <label className="block">
            <span className={label}>{ar ? "الوصف (اختياري)" : "Description (optional)"}</span>
            <textarea
              className="input min-h-24 w-full"
              maxLength={5000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
            <span className="mt-1 block text-end text-[11px] text-muted-foreground" dir="ltr">
              {description.length}/5000
            </span>
          </label>

          <div>
            <span className={label}>
              {ar
                ? "صورة المعاينة (اختياري، حتى ٢٠ ميجابايت)"
                : "Preview image (optional, up to 20 MB)"}
            </span>
            {previewUrl ? (
              <div className="relative inline-block">
                <img
                  src={previewUrl}
                  alt=""
                  className="h-28 w-44 rounded-xl border border-border/60 object-cover"
                />
                {!busy && (
                  <button
                    type="button"
                    aria-label={ar ? "إزالة المعاينة" : "Remove preview"}
                    onClick={() => pickPreview(null)}
                    className="absolute end-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-background/80 text-foreground"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => prevRef.current?.click()}
                className="flex h-28 w-44 flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-border/70 text-xs font-bold text-muted-foreground hover:border-primary/60 hover:text-primary"
              >
                <ImagePlus className="h-5 w-5" />
                {ar ? "أضف صورة" : "Add image"}
              </button>
            )}
            <input
              ref={prevRef}
              aria-label={ar ? "صورة المعاينة" : "Preview image"}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              onChange={(e) => {
                pickPreview(e.target.files?.[0] ?? null);
                e.target.value = "";
              }}
            />
          </div>

          {busy && (
            <div>
              <Progress
                value={Math.round((done / (files.length + (preview ? 1 : 0))) * 100)}
                className="h-2"
              />
              <p className="mt-1.5 text-center text-xs text-muted-foreground">
                {ar
                  ? `جاري الرفع ${Math.min(done + 1, files.length)} من ${files.length}...`
                  : `Uploading ${Math.min(done + 1, files.length)} of ${files.length}...`}
              </p>
            </div>
          )}

          <button
            type="button"
            disabled={!canSubmit}
            onClick={() => void submit()}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-primary/60 bg-gradient-to-br from-primary/35 to-cyan/20 text-sm font-extrabold text-foreground shadow-[0_0_24px_-8px_var(--color-primary)] transition hover:shadow-[0_0_32px_-6px_var(--color-primary)] disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none"
          >
            {busy ? (
              <LoaderCircle className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            {busy
              ? ar
                ? "جاري الإرسال..."
                : "Submitting..."
              : ar
                ? "إرسال للمراجعة"
                : "Submit for review"}
          </button>

          {own.data?.length ? (
            <div className="mt-2 border-t border-border/60 pt-4">
              <h2 className="mb-2 text-sm font-bold">{ar ? "مواردي" : "My submissions"}</h2>
              <ul className="space-y-2">
                {own.data.map((r) => {
                  const b = statusBadge(r.status);
                  return (
                    <li
                      key={r.id}
                      className="rounded-xl border border-border/50 bg-surface-2/30 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="min-w-0 flex-1 break-words font-semibold">{r.title}</span>
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold ${b.c}`}
                        >
                          <b.I className="h-3 w-3" />
                          {b.t}
                        </span>
                      </div>
                      {r.review_reason && (
                        <p className="mt-1.5 break-words text-muted-foreground">
                          {r.review_reason}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
