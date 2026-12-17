import { useRef, useState, type FormEvent } from "react";
import { Ellipsis, Flag, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";

const reasons = ["duplicate", "counterfeit", "not_working", "rights_owner", "other"] as const;
type Reason = (typeof reasons)[number];
const copy = {
  ar: {
    menu: "خيارات المورد", report: "إبلاغ", heading: "إبلاغ عن المورد", close: "إغلاق", reason: "سبب البلاغ",
    desc: "اختار سبب البلاغ. الإدارة هتراجع البلاغ قبل ما تاخد أي إجراء.",
    labels: { duplicate: "محتوى مكرر", counterfeit: "محتوى مغشوش", not_working: "المورد مش شغال", rights_owner: "أنا صاحب المورد وليّ حقوقه وحد تاني رفعه", other: "سبب آخر" },
    details: "تفاصيل البلاغ", optional: "اختياري", required: "مطلوب",
    optionalHint: "اكتب أي تفاصيل تساعدنا نراجع البلاغ.",
    rightsHint: "وضّح علاقتك بالمورد. لو فيه رابط للعمل الأصلي أو دليل على حقوقك، ضيفه هنا من غير بيانات حساسة.",
    otherHint: "وضّح سبب البلاغ عشان الإدارة تعرف تراجعه.",
    short: "اكتب ١٠ حروف على الأقل لتوضيح البلاغ.", cancel: "إلغاء", send: "إرسال البلاغ", sending: "جاري الإرسال…",
    done: "تم إرسال البلاغ للإدارة.", duplicate: "عندك بلاغ مفتوح على المورد ده بالفعل. تقدر تبلغ تاني بعد مراجعته.",
    limit: "أرسلت بلاغات كتير في وقت قصير. جرّب تاني بعد ساعة.", missing: "المورد ده مش متاح للبلاغ دلوقتي.",
    denied: "الحساب ده مش قادر يرسل بلاغات دلوقتي.", failed: "تعذر إرسال البلاغ. التفاصيل لسه موجودة، جرّب تاني.",
  },
  en: {
    menu: "Resource options", report: "Report", heading: "Report this resource", close: "Close", reason: "Reason for reporting",
    desc: "Choose a reason. The team will review the report before taking any action.",
    labels: { duplicate: "Duplicate content", counterfeit: "Counterfeit content", not_working: "The resource does not work", rights_owner: "I own the rights to this resource and someone else uploaded it", other: "Other reason" },
    details: "Report details", optional: "optional", required: "required",
    optionalHint: "Add any details that would help us review your report.",
    rightsHint: "Explain your connection to the resource. If you have a link to the original work or other proof, add it without sharing sensitive details.",
    otherHint: "Explain why you are reporting the resource so the team can review it.",
    short: "Enter at least 10 characters to explain your report.", cancel: "Cancel", send: "Submit report", sending: "Submitting…",
    done: "Report sent for review.", duplicate: "You already have an open report on this resource. You can report it again after a decision.",
    limit: "You have sent several reports in a short time. Try again after an hour.", missing: "This resource is no longer available to report.",
    denied: "This account cannot submit reports right now.", failed: "Could not send the report. Your details are still here. Please try again.",
  },
} as const;

export function ResourceReportMenu({ resourceId, resourceTitle }: { resourceId: string; resourceTitle: string }) {
  const { lang, dir } = useI18n();
  const { requireAuth } = useAuth();
  const s = copy[lang];
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<Reason | "">("");
  const [details, setDetails] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const needsDetails = reason === "rights_owner" || reason === "other";

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!reason || pending.current) return;
    if (needsDetails && Array.from(details.trim()).length < 10) { setError(s.short); return; }
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const { error: failure } = await supabase.rpc("submit_resource_report", {
        _id: resourceId, _reason: reason, _details: details.trim(),
      });
      if (failure) {
        setError(failure.code === "23505" ? s.duplicate : failure.code === "42501" ? s.denied :
          failure.message === "report_rate_limit" ? s.limit : failure.message === "target_not_found" ? s.missing : s.failed);
        return;
      }
      toast.success(s.done);
      setOpen(false);
      setReason("");
      setDetails("");
    } catch {
      setError(s.failed);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };

  return <>
    <DropdownMenu dir={dir}>
      <DropdownMenuTrigger asChild>
        <Button ref={trigger} variant="ghost" size="icon" className="h-9 w-9 shrink-0" aria-label={s.menu}>
          <Ellipsis className="h-5 w-5" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-36" dir={dir}>
        <DropdownMenuItem onSelect={() => requireAuth(() => setOpen(true))}>
          <Flag className="me-2 h-4 w-4" aria-hidden />{s.report}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    {open && <Dialog open={open} onOpenChange={(next) => { if (!busy) { setOpen(next); setError(""); } }}>
      <DialogContent dir={dir} className="max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-lg overflow-y-auto rounded-2xl p-4 text-start sm:p-6 [&>button.absolute]:hidden" onCloseAutoFocus={(event) => { event.preventDefault(); trigger.current?.focus(); }}>
        <div className="absolute end-3 top-3">
          <button type="button" aria-label={s.close} disabled={busy} onClick={() => { setOpen(false); setError(""); }} className="grid h-9 w-9 place-items-center rounded-lg text-muted-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary"><X className="h-4 w-4" aria-hidden /></button>
        </div>
        <div className="pe-8">
          <div className="mb-2 flex items-center gap-2 text-primary"><Flag className="h-5 w-5" aria-hidden /><DialogTitle>{s.heading}</DialogTitle></div>
          <p className="mb-1 line-clamp-2 text-sm font-semibold" dir="auto">{resourceTitle}</p>
          <DialogDescription>{s.desc}</DialogDescription>
        </div>
        <form onSubmit={submit} className="grid gap-4">
          <fieldset disabled={busy} className="grid gap-2">
            <legend className="mb-2 text-sm font-bold">{s.reason}</legend>
            {reasons.map((value) => <label key={value} className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border bg-surface/60 px-3 py-2.5 text-sm leading-snug has-[:checked]:border-primary has-[:checked]:bg-primary/10">
              <input type="radio" name="report-reason" className="mt-0.5 shrink-0 accent-primary" value={value} checked={reason === value} onChange={() => { setReason(value); setError(""); }} />
              <span>{s.labels[value]}</span>
            </label>)}
          </fieldset>
          <label className="grid gap-1.5 text-sm font-semibold">
            <span>{s.details} <span className="font-normal text-muted-foreground">({needsDetails ? s.required : s.optional})</span></span>
            <textarea dir="auto" rows={3} className="input min-h-20 w-full resize-y" disabled={busy} required={needsDetails} maxLength={2000} value={details} onChange={(event) => { setDetails(event.target.value); if (error === s.short) setError(""); }} />
            <span className="text-xs font-normal leading-relaxed text-muted-foreground">{reason === "rights_owner" ? s.rightsHint : reason === "other" ? s.otherHint : s.optionalHint}</span>
          </label>
          {error && <p role="alert" className="rounded-lg border border-destructive/40 p-2.5 text-sm" >{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => { setOpen(false); setError(""); }}>{s.cancel}</Button>
            <Button type="submit" disabled={busy || !reason}>{busy && <Loader2 className="animate-spin" aria-hidden />}{busy ? s.sending : s.send}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>}
  </>;
}
