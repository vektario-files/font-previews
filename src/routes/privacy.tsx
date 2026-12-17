import { createFileRoute } from "@tanstack/react-router";

import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "سياسة الخصوصية | Privacy Policy | Vektario" },
      { name: "description", content: "تعرّف على البيانات التي تستخدمها فيكتاريو لتشغيل المنصة وكيف تدير بيانات حسابك." },
    ],
  }),
  component: Page,
});

const AR = [
  "آخر تحديث: نوفمبر 2026.",
  "Vektario منصة للمصممين. نجمع فقط ما يلزم لتشغيل حسابك: الاسم واسم المستخدم، والبريد الإلكتروني وصورة الملف الشخصي إن دخلت بحساب Google، وما تضيفه أنت داخل المنصة (مشاريع، منشورات، ملفات، رسائل Vektario AI).",
  "تسجيل الدخول: يمكنك الدخول بحساب Google أو باسم مستخدم وكلمة سر. عند إنشاء حساب بالاسم تظهر لك كود استرجاع مرة واحدة فقط، وهو الطريقة الوحيدة لاسترجاع كلمة السر. نحتفظ بنسخة مشفّرة منه للتحقق فقط، ولا نستطيع إظهاره لك مرة أخرى. كلمات السر تُخزَّن بشكل مجزّأ (hashed) ولا يمكن لأحد قراءتها.",
  "لا نبيع بياناتك ولا نشاركها مع أي جهة إعلانية. لا يرى بياناتك الخاصة غيرك، إلا ما اخترت نشره في المجتمع.",
  "الجهات التي تعالج البيانات لتشغيل المنصة: Supabase (قاعدة البيانات وتسجيل الدخول وتخزين الملفات)، وCloudflare (استضافة الموقع وحمايته)، وGoogle (تسجيل الدخول بحساب Google، وخدمة Gemini للذكاء الاصطناعي). كل جهة تعالج البيانات بالقدر اللازم لتقديم خدمتها فقط.",
  "Vektario AI: عند استخدامه تُرسل رسائلك (وصورك إن أرفقتها) إلى خدمة Gemini من Google لتوليد الرد فقط. لا تضع معلومات حساسة في المحادثة.",
  "مدة الاحتفاظ: نحتفظ ببيانات حسابك طالما حسابك موجود. عند حذف الحساب تُحذف بياناتك وملفاتك خلال مدة معقولة، وقد تبقى نسخ احتياطية مؤقتة لدى مزوّد الخدمة لفترة قصيرة.",
  "حقوقك: يمكنك تعديل بياناتك من الإعدادات، وطلب حذف حسابك وبياناتك في أي وقت من الإعدادات أو بمراسلتنا على mahmmohgcgfdf@gmail.com أو من صفحة «تواصل معنا».",
  "قد نحدّث هذه السياسة من وقت لآخر، وسنغيّر تاريخ آخر تحديث أعلاها."
];

const EN = [
  "Last updated: November 2026.",
  "Vektario is a platform for designers. We only collect what is needed to run your account: your name and username, your email and profile picture if you sign in with Google, and what you add inside the platform (projects, posts, files, Vektario AI messages).",
  "Signing in: you can sign in with Google or with a username and password. When you create a username account you are shown a recovery code once; it is the only way to recover your password. We keep only a protected (hashed) copy for verification and cannot show it to you again. Passwords are stored hashed and nobody can read them.",
  "We do not sell your data or share it with advertisers. Nobody but you can see your private data, except what you choose to publish to the community.",
  "Services that process data to run the platform: Supabase (database, sign-in and file storage), Cloudflare (hosting and protection), and Google (Google sign-in and the Gemini AI service). Each processes data only as needed to provide its service.",
  "Vektario AI: when you use it, your messages (and images, if you attach them) are sent to Google's Gemini service only to generate the reply. Do not put sensitive information in the chat.",
  "Retention: we keep your account data while your account exists. When you delete your account, your data and files are deleted within a reasonable time, and short-lived backups may remain with our service providers for a limited period.",
  "Your rights: you can edit your data in Settings, and ask to delete your account and data at any time from Settings, by writing to mahmmohgcgfdf@gmail.com, or through the Contact page.",
  "We may update this policy from time to time and will change the last-updated date above."
];

function Page() {
  const { lang } = useI18n();
  const isAr = lang === "ar";
  return (
    <div className="mx-auto max-w-2xl px-4 py-16" dir={isAr ? "rtl" : "ltr"}>
      <h1 className="mb-6 text-2xl font-extrabold">{isAr ? "سياسة الخصوصية" : "Privacy Policy"}</h1>
      <div className="grid gap-4 text-sm leading-relaxed text-muted-foreground">
        {(isAr ? AR : EN).map((x) => (
          <p key={x}>{x}</p>
        ))}
      </div>
    </div>
  );
}
