import { createFileRoute } from "@tanstack/react-router";

import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "شروط الاستخدام | Terms of Service | Vektario" },
      { name: "description", content: "اقرأ شروط استخدام منصة فيكتاريو وقواعد الحساب والمحتوى المنشور." },
    ],
  }),
  component: Page,
});

const AR = [
  "آخر تحديث: نوفمبر 2026.",
  "باستخدامك Vektario فإنك توافق على هذه الشروط وعلى استخدام المنصة بشكل قانوني ومحترم.",
  "حسابك: أنت مسؤول عن حسابك وعن الحفاظ على كلمة السر وكود الاسترجاع. لا تشارك حسابك مع غيرك.",
  "المحتوى: أنت مسؤول عن كل ما تنشره أو ترفعه، ويجب ألا يكون مسيئًا أو منتهكًا لحقوق الآخرين. تبقى ملكية أعمالك لك، وتمنحنا فقط إذن عرضها داخل المنصة حسب ما تختار نشره.",
  "نحتفظ بحق إزالة أي محتوى مخالف أو إيقاف الحسابات المسيئة.",
  "Vektario AI: الردود إرشادية وقد تحتوي على أخطاء، فراجعها قبل الاعتماد عليها. قد يكون للاستخدام حدود لكل مستخدم لحماية الخدمة للجميع.",
  "المنصة تُقدَّم كما هي دون ضمان توفّر دائم، وقد نغيّر أو نوقف أجزاء منها.",
  "الخصوصية: تعرّف على كيفية التعامل مع بياناتك في سياسة الخصوصية.",
  "قد نحدّث هذه الشروط من وقت لآخر، واستمرارك في الاستخدام يعني موافقتك على التحديث."
];

const EN = [
  "Last updated: November 2026.",
  "By using Vektario you agree to these terms and to use the platform lawfully and respectfully.",
  "Your account: you are responsible for your account and for keeping your password and recovery code safe. Do not share your account.",
  "Content: you are responsible for everything you post or upload, and it must not be abusive or infringe others' rights. You keep ownership of your work and only give us permission to display it in the platform as you choose to publish it.",
  "We may remove violating content or suspend abusive accounts.",
  "Vektario AI: answers are guidance only and may contain mistakes, so review them before relying on them. Usage limits per user may apply to protect the service for everyone.",
  "The platform is provided as is, with no guarantee of constant availability, and we may change or stop parts of it.",
  "Privacy: see the Privacy Policy for how your data is handled.",
  "We may update these terms from time to time; continuing to use Vektario means you accept the update."
];

function Page() {
  const { lang } = useI18n();
  const isAr = lang === "ar";
  return (
    <div className="mx-auto max-w-2xl px-4 py-16" dir={isAr ? "rtl" : "ltr"}>
      <h1 className="mb-6 text-2xl font-extrabold">{isAr ? "شروط الاستخدام" : "Terms of Service"}</h1>
      <div className="grid gap-4 text-sm leading-relaxed text-muted-foreground">
        {(isAr ? AR : EN).map((x) => (
          <p key={x}>{x}</p>
        ))}
      </div>
    </div>
  );
}
