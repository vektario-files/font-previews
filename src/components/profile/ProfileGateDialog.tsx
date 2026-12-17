import { useNavigate } from "@tanstack/react-router";
import { UserRoundPen } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { profileGate, useProfileGateOpen } from "@/lib/profile";
import { useI18n } from "@/lib/i18n";

const TXT = {
  ar: {
    title: "أكمل ملفك الشخصي أولًا",
    body: "للنشر والتعليق والإعجاب والمتابعة في مجتمع Vektario، أكمل ملفك الشخصي. لن يستغرق الأمر سوى دقيقة.",
    go: "أكمل ملفك الآن",
    later: "لاحقًا",
  },
  en: {
    title: "Complete your profile first",
    body: "To post, comment, like and follow in the Vektario community, finish your profile. It only takes a minute.",
    go: "Complete my profile",
    later: "Later",
  },
} as const;

export function ProfileGateDialog() {
  const open = useProfileGateOpen();
  const { lang } = useI18n();
  const t = TXT[lang];
  const navigate = useNavigate();
  return (
    <Dialog open={open} onOpenChange={(o) => !o && profileGate.close()}>
      <DialogContent className="w-[calc(100%-2rem)] max-w-sm rounded-2xl border-border/60 bg-surface p-7 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-gradient-to-br from-primary/25 to-cyan/20 text-primary">
          <UserRoundPen className="h-6 w-6" />
        </span>
        <DialogTitle className="mt-2 text-lg font-bold">{t.title}</DialogTitle>
        <DialogDescription className="text-sm leading-relaxed text-muted-foreground">{t.body}</DialogDescription>
        <div className="mt-3 grid gap-2">
          <button
            type="button"
            onClick={() => {
              profileGate.close();
              void navigate({ to: "/complete-profile" });
            }}
            className="h-11 rounded-xl bg-gradient-to-l from-primary to-cyan text-sm font-bold text-primary-foreground shadow-glow transition hover:opacity-95"
          >
            {t.go}
          </button>
          <button type="button" onClick={() => profileGate.close()} className="h-10 rounded-xl text-sm font-semibold text-muted-foreground transition hover:bg-accent">
            {t.later}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
