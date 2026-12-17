import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { jsonrepair } from "jsonrepair";

export const PROJECT_TYPES = [
  "تصميم شعار وهوية بصرية",
  "تصاميم سوشيال ميديا",
  "تصميم بروشور ومطبوعات",
  "تصميم واجهات UI/UX",
] as const;
export type ProjectType = (typeof PROJECT_TYPES)[number];

const InputSchema = z.object({
  mode: z.enum(["before", "after"]).optional().default("after"),
  experience: z.enum(["مبتدئ", "متوسط", "محترف"]),
  projectType: z.enum(PROJECT_TYPES),
  hours: z.number().min(0.5).max(2000),
  market: z.enum(["LOCAL", "GULF", "USA"]),
  projectDetails: z.string().trim().min(1).max(4000).optional(),
  imageBase64: z.string().min(1).max(35_000_000).optional(),
  imageMime: z.string().min(1).max(64).optional(),
  lang: z.enum(["ar", "en"]).optional().default("ar"),
}).superRefine((data, context) => {
  if (data.mode === "before" && !data.projectDetails) {
    context.addIssue({ code: "custom", path: ["projectDetails"], message: "Project details are required." });
  }
  if (data.mode === "after" && (!data.imageBase64 || !data.imageMime)) {
    context.addIssue({ code: "custom", path: ["imageBase64"], message: "A design image is required." });
  }
});

// ================= ثوابت التسعير =================
const HourlyRate: Record<"مبتدئ" | "متوسط" | "محترف", number> = {
  "مبتدئ": 95,
  "متوسط": 215,
  "محترف": 410,
};


const MarketMultiplier: Record<"LOCAL" | "GULF" | "USA", number> = {
  LOCAL: 1.0,
  GULF: 1.25,
  USA: 1.5,
};

const ProjectMultiplier: Record<ProjectType, number> = {
  "تصميم شعار وهوية بصرية": 1.5,
  "تصاميم سوشيال ميديا": 1.0,
  "تصميم بروشور ومطبوعات": 1.2,
  "تصميم واجهات UI/UX": 2.0,
};

export type QualityCriterion = {
  name: string;
  score: number; // 0-100
  note: string;
};

export type PricingResult = {
  recommendedPrice: number;
  minPrice: number;
  maxPrice: number;
  currency: string;
  detectedType: ProjectType | null;
  detectionConfidence: number; // 0-100
  criteria: QualityCriterion[];
  averageQuality: number; // 0-100
  designNotes: string;
  /** Set only when the project details clearly describe a different kind of project. */
  mismatch?: { selected: string; mentioned: string; summary: string } | null;
};

const CRITERIA_KEYS = [
  "جودة التصميم",
  "التوازن البصري",
  "الألوان والهوية",
  "وضوح المحتوى",
] as const;


export const estimatePrice = createServerFn({ method: "POST" })
  .validator((data: unknown) => InputSchema.parse(data))
  .handler(async ({ data }): Promise<PricingResult> => {
    // The AI key is optional. The price itself is pure math and must always be
    // returned; the AI only writes the pricing reason and detects the project
    // type. If the key is missing or the gateway fails, the calculator still
    // answers with the price and range.
    const key = process.env["LOVABLE_API_KEY"] ?? "";

    const isBefore = data.mode === "before";
    const systemPrompt = isBefore
      ? `أنت خبير تسعير مشاريع تصميم. حلّل وصف مشروع لم يبدأ تنفيذه بعد، دون احتساب أي سعر (السعر يُحسب رياضياً في نظامنا).

اكتب "سبب التسعير" كفقرة احترافية قصيرة من 3 إلى 5 أسطر تربط نطاق المشروع المتوقع بمستوى الخبرة وعدد الساعات المتوقع ونوع المشروع والسوق، وتوضح لماذا التقدير عادل. لا تقيّم جودة تصميم لم يُنفذ، ولا تغيّر نوع المشروع الذي اختاره المستخدم.

قبل ذلك، افهم معنى وسياق تفاصيل المشروع (وليس مطابقة كلمات) وقارنها بنوع المشروع الذي اختاره المستخدم:
- "typeMatches": false فقط إذا كانت التفاصيل تصف بوضوح نوع عمل مختلفاً (مثل اختيار شعار والتفاصيل تصف بوستر سوشيال ميديا).
- الصياغة المختلفة أو المرادفات أو الاختلاف البسيط = متطابق. الهوية البصرية تشمل الشعار والألوان والخطوط والكروت = متطابق مع "تصميم شعار وهوية بصرية". البوستر والمنشور والإعلان الرقمي = سوشيال ميديا. الفلاير والبروشور والكتالوج والكروت المطبوعة = مطبوعات. التطبيق والموقع والواجهة = UI/UX.
- إذا كان النص غامضاً أو غير كافٍ للحكم، اعتبره متطابقاً (true).
- عند عدم التطابق: "mentionedType" اسم قصير جداً لما ذُكر (مثل: بوستر)، و"mentionedSummary" وصف قصير لما يريده المستخدم (مثل: بوستر لمدرس سوشيال ميديا).

اكتب designNotes وmentionedType وmentionedSummary بـ${data.lang === "en" ? "اللغة الإنجليزية" : "اللغة العربية"}.
أعِد JSON خالصاً فقط بهذا الشكل:
{
  "typeMatches": <true أو false>,
  "mentionedType": "<فارغ إن كان متطابقاً>",
  "mentionedSummary": "<فارغ إن كان متطابقاً>",
  "designNotes": "<سبب التسعير>"
}`
      : `أنت خبير تصميم ومحلّل بصري محترف. مهمتك تحليل الصورة المرفقة فقط، دون احتساب أي سعر (السعر يُحسب رياضياً في نظامنا).

المطلوب:
0) التحقق أولاً من صلاحية الصورة: هل تحتوي فعلياً على عمل تصميمي واضح (شعار، منشور، مطبوعة، واجهة)؟
   اعتبر الصورة غير صالحة إذا كانت: فارغة أو بيضاء أو سوداء بالكامل، أو مجرد لون واحد، أو صورة شخصية/طبيعة/سكرين شوت عادي لا علاقة له بالتصميم، أو ضبابية وغير واضحة لدرجة تمنع التحليل.
   في هذه الحالة أعِد "isValidDesign": false مع "invalidReason" قصير، ولا تُقيّم المعايير.

1) تحديد نوع المشروع تلقائياً من الصورة من ضمن هذه الأنواع فقط:
   - "تصميم شعار وهوية بصرية"
   - "تصاميم سوشيال ميديا"
   - "تصميم بروشور ومطبوعات"
   - "تصميم واجهات UI/UX"
   مع نسبة ثقة من 0 إلى 100.

2) تقييم كل معيار من المعايير التالية من 0 إلى 100 مع ملاحظة قصيرة (سطر واحد):
   ${CRITERIA_KEYS.map((k) => `"${k}"`).join(", ")}

3) كتابة "سبب التسعير": فقرة احترافية قصيرة (3-5 أسطر) تربط جودة التصميم ومستوى الخبرة وعدد الساعات ونوع المشروع والسوق، وتشرح للمستخدم لماذا السعر عادل. تجنّب الإيموجي والقوالب الثابتة، وأعِد الصياغة بأسلوب مختلف في كل مرة.

مهم جداً بشأن اللغة: يجب أن تُكتب قيم "note" و"designNotes" و"invalidReason" بـ${
      data.lang === "en" ? "اللغة الإنجليزية" : "اللغة العربية"
    }، أما قيمة "detectedType" وقيم "name" فتبقى بالعربية بالحرف كما هي مذكورة أعلاه.

أعِد JSON خالصاً بهذا الشكل فقط دون أي نص إضافي:
{
  "isValidDesign": <true أو false>,
  "invalidReason": "<سبب قصير إن كانت غير صالحة، وإلا اتركه فارغاً>",
  "detectedType": "<أحد الأنواع الأربعة أعلاه بالحرف>",
  "detectionConfidence": <رقم 0-100>,
  "criteria": [ { "name": "<اسم المعيار>", "score": <0-100>, "note": "<ملاحظة قصيرة>" }, ... ],
  "designNotes": "<سبب التسعير>"
}`;



    const marketLabel = data.market === "LOCAL" ? "السوق المحلي (مصر)" : data.market === "GULF" ? "السوق الخليجي" : "السوق الأمريكي";
    const marketLabelEn = data.market === "LOCAL" ? "the local market (Egypt)" : data.market === "GULF" ? "the Gulf market" : "the US market";
    const userText = `بيانات المشروع (لسياق كتابة سبب التسعير فقط، ولا تحسب السعر):
- مستوى الخبرة: ${data.experience}
- نوع المشروع الذي اختاره المستخدم: ${data.projectType}
- ${isBefore ? "عدد الساعات المتوقعة" : "عدد الساعات الفعلية"}: ${data.hours}
- السوق: ${marketLabel}
${isBefore ? `- تفاصيل المشروع: ${data.projectDetails}` : ""}

${isBefore ? "حلّل تفاصيل المشروع والصورة المرجعية إن وُجدت، ثم أعد JSON بالشكل المطلوب فقط." : "حلّل الصورة بعمق وأعد JSON بالشكل المطلوب فقط."}`;

    const userContent: Array<
      | { type: "text"; text: string }
      | { type: "image_url"; image_url: { url: string } }
    > = [{ type: "text", text: userText }];
    if (data.imageBase64 && data.imageMime) {
      userContent.push({
        type: "image_url",
        image_url: { url: `data:${data.imageMime};base64,${data.imageBase64}` },
      });
    }

    let parsed: {
      isValidDesign?: boolean;
      invalidReason?: string;
      detectedType?: string;
      detectionConfidence?: number;
      criteria?: Array<{ name: string; score: number; note: string }>;
      designNotes?: string;
      typeMatches?: boolean;
      mentionedType?: string;
      mentionedSummary?: string;
    } | null = null;

    if (key) {
      try {
        const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "Lovable-API-Key": key,
          },
          body: JSON.stringify({
            model: "google/gemini-2.5-flash",
            messages: [
              { role: "system", content: systemPrompt },
              {
                role: "user",
                content: userContent,
              },
            ],
            response_format: { type: "json_object" },
          }),
        });

        if (!res.ok) {
          const errText = await res.text();
          console.error("AI gateway error:", res.status, errText);
        } else {
          const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
          const text = json.choices?.[0]?.message?.content ?? "";
          const safeParse = (raw: string): typeof parsed => {
            const cleaned = raw.replace(/^\s*```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "");
            const match = cleaned.match(/\{[\s\S]*\}/);
            for (const candidate of [cleaned, match?.[0]]) {
              if (!candidate) continue;
              try {
                return JSON.parse(candidate);
              } catch {
                try {
                  return JSON.parse(jsonrepair(candidate));
                } catch {
                  /* try next */
                }
              }
            }
            return null;
          };
          parsed = safeParse(text);
          if (!parsed) console.error("Unparseable AI pricing response:", text.slice(0, 500));
        }
      } catch (error) {
        console.error("AI pricing request failed:", error);
      }
    }

    if (!isBefore && parsed?.isValidDesign === false) {
      throw new Error(
        data.lang === "en"
          ? "Analysis failed: the uploaded image is empty, unclear, or does not contain design work that can be evaluated. Please upload a clear image of the design and try again."
          : "تعذر تحليل التصميم: الصورة المرفوعة فارغة أو غير واضحة أو لا تحتوي على عمل تصميمي يمكن تقييمه. يرجى رفع صورة واضحة للتصميم ثم إعادة المحاولة."
      );
    }



    // Normalize criteria
    const criteria: QualityCriterion[] = isBefore || !parsed ? [] : CRITERIA_KEYS.map((name) => {
      const found = parsed.criteria?.find((c) => c.name?.trim() === name);
      const score = Math.max(0, Math.min(100, Math.round(Number(found?.score ?? 0))));
      return { name, score, note: (found?.note ?? "").toString().slice(0, 200) };
    });
    const averageQuality = Math.round(
      criteria.reduce((s, c) => s + c.score, 0) / (criteria.length || 1)
    );

    // Validate detectedType
    const detected = isBefore
      ? data.projectType
      : (PROJECT_TYPES as readonly string[]).includes(parsed?.detectedType ?? "")
        ? (parsed?.detectedType as ProjectType)
        : null;
    const detectionConfidence = isBefore
      ? 100
      : Math.max(0, Math.min(100, Math.round(Number(parsed?.detectionConfidence ?? 0))));

    // ============ الحساب الرياضي الثابت ============
    const finalPrice = Math.round(
      HourlyRate[data.experience] *
        MarketMultiplier[data.market] *
        data.hours *
        ProjectMultiplier[data.projectType]
    );
    // نطاق تفاوض ثابت ±15% (بدون عشوائية)
    const minPrice = Math.round(finalPrice * 0.85);
    const maxPrice = Math.round(finalPrice * 1.15);

    const fallbackNotes =
      data.lang === "en"
        ? `The recommended price comes from a fixed formula: ${HourlyRate[data.experience]} EGP per hour for your experience level x market factor ${MarketMultiplier[data.market]} (${marketLabelEn}) x ${data.hours} hours x ${ProjectMultiplier[data.projectType]} for this project type. The range shown is 15% either side of the recommended price, which leaves room to negotiate without underpricing the work.`
        : `السعر محسوب بمعادلة ثابتة: ${HourlyRate[data.experience]} ج.م للساعة حسب مستوى الخبرة × معامل السوق ${MarketMultiplier[data.market]} (${marketLabel}) × ${data.hours} ساعة × معامل نوع المشروع ${ProjectMultiplier[data.projectType]}. النطاق المعروض ±15% حول السعر المقترح، ويمنحك مساحة تفاوض بدون أن تبخس قيمة العمل.`;
    const designNotes = (parsed?.designNotes ?? "").toString().trim() || fallbackNotes;

    return {
      recommendedPrice: finalPrice,
      minPrice,
      maxPrice,
      currency: "EGP",
      detectedType: detected,
      detectionConfidence,
      criteria,
      averageQuality,
      designNotes,
      mismatch:
        isBefore && parsed?.typeMatches === false && (parsed.mentionedType ?? "").toString().trim()
          ? {
              selected: data.projectType,
              mentioned: String(parsed.mentionedType).trim().slice(0, 80),
              summary: String(parsed.mentionedSummary ?? parsed.mentionedType).trim().slice(0, 200),
            }
          : null,
    };
  });
