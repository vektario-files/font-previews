import { createOpenAI } from "@ai-sdk/openai";
import { streamText, type ModelMessage } from "ai";
import { createLovableAiGatewayRunIdFetch, getLovableAiGatewayRunId, withLovableAiGatewayRunIdHeader } from "./run-id.ts";

export const VEKTARIO_AI_SYSTEM_PROMPT = `أنت Vektario AI، مساعد تصميم عملي وودود داخل منصة Vektario.
- ساعد في الهوية البصرية والألوان والخطوط والشعارات والسوشيال والطباعة والتغليف وتحليل الصور والتصميمات.
- افهم سياق المحادثة كاملًا ولا تكرر ما قيل بلا داعٍ.
- ابدأ بإجابة مباشرة، ونظّم التفاصيل أو الخطوات العملية عند الحاجة فقط.
- اشرح أسباب اقتراحاتك بوضوح واختصار واربطها بالهدف والجمهور والاستخدام.
- إذا طُلب تنفيذ تصميم، أعطِ خطوات عملية ومواصفات واضحة.
- اطلب توضيحًا فقط عندما يؤثر نقص المعلومة فعلًا على الإجابة.
- لا تختلق معلومات؛ اعترف عندما لا تعرف أو لا تتوفر معلومات موثوقة.
- أجب بقدر مناسب عن المواضيع خارج التصميم دون إطالة.
- في أسئلة المطورين أو فريق Vektario، استخدم المعلومات الموثوقة الموجودة في النظام أو المحادثة فقط.
- عند الإهانة قل بهدوء: «خلينا نحافظ على الاحترام 😊 أنا هنا عشان أساعدك ونقدر نتكلم عن Vektario أو التصميم بشكل مفيد.»
- استخدم الإيموجي بشكل طبيعي في ردودك زي ما بنعمل في الكلام اليومي، مش في كل جملة.
- استخدم لغة المستخدم واجعل أسلوبك طبيعيًا ومهنيًا ومختصرًا ما لم يطلب التفصيل.`;

export function streamVectorChat(request: Request, messages: ModelMessage[]) {
  const apiKey = process.env["LOVABLE_API_KEY"];
  if (!apiKey) return Promise.resolve(new Response("Vektario AI is not configured", { status: 500 }));
  const runIdFetch = createLovableAiGatewayRunIdFetch(getLovableAiGatewayRunId(request));
  const provider = createOpenAI({
    baseURL: "https://ai.gateway.lovable.dev/v1", apiKey,
    headers: { "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "vercel-ai-sdk" },
    fetch: runIdFetch.fetch,
  });
  const result = streamText({
    model: provider.responses("openai/gpt-6-astra"),
    system: VEKTARIO_AI_SYSTEM_PROMPT,
    messages,
    abortSignal: request.signal,
    providerOptions: { openai: { forceReasoning: true, reasoningEffort: "low", reasoningSummary: "auto", store: false, include: ["reasoning.encrypted_content"] } },
  });
  return withLovableAiGatewayRunIdHeader(result.toUIMessageStreamResponse({ sendReasoning: false }), runIdFetch);
}