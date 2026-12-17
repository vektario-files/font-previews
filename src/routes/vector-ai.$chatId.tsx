import { createFileRoute } from "@tanstack/react-router";
import { VectorAiPage } from "./vector-ai";

export const Route = createFileRoute("/vector-ai/$chatId")({
  head: () => ({ meta: [
    { title: "Vektario AI | محادثة تصميم" },
    { name: "description", content: "تابع محادثتك المحفوظة مع Vektario AI، مساعدك الذكي للتصميم." },
    { property: "og:title", content: "Vektario AI | محادثة تصميم" },
    { property: "og:description", content: "تابع محادثتك المحفوظة مع Vektario AI." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: VectorAiChatRoute,
});

function VectorAiChatRoute() {
  return <VectorAiPage />;
}