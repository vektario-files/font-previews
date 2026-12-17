// ===== Vektario — Resources Library data =====
// Demo data for now. Replace/extend freely: adding a real `downloadUrl`
// or `previewUrl` automatically enables the matching button in the UI.

export type ResourceCategory =
  | "Fonts"
  | "Mockups"
  | "Icons"
  | "Textures"
  | "Templates"
  | "UI Kits"
  | "Illustrations"
  | "Presets"
  | "Prompts"
  // Arabic calligraphy pieces: licensed source artwork, cleaned and published
  // as transparent PNGs. Stored as an ASCII slug like every other category.
  | "Calligraphy"
  | "png";

export interface Resource {
  id: string;
  title: string;
  category: ResourceCategory;
  /** File format badge, e.g. PSD / AI / OTF / SVG */
  type: string;
  descAr: string;
  descEn: string;
  /** Optional preview image URL (absolute). Null → file-type visual is used. */
  previewImage: string | null;
  /** Number of files/assets inside the resource. */
  assetCount: number;
  downloadUrl: string | null;
  previewUrl: string | null;
  featured: boolean;
  /** ISO date */
  createdAt: string;
  /** Extra keywords (AR/EN) used by search */
  tags: string[];
  /** Publisher info. Absent → published by the Vektario team. */
  ownerName?: string;
  ownerProfession?: string;
  ownerAvatar?: string | null;
  ownerId?: string;
  /** Publisher is a verified account: shows the badge next to the name. */
  ownerVerified?: boolean;
  files?: { id: string; name: string; storage_path: string; size_bytes: number; mime: string }[];
  /** Total file size in bytes. Absent → unknown, never shown. */
  fileSizeBytes?: number;
}

export const CATEGORIES: ResourceCategory[] = [
  "Fonts",
  "Mockups",
  "Icons",
  "Textures",
  "Templates",
  "UI Kits",
  "Illustrations",
  "Presets",
  // Prompts are written resources (a TXT holding the prompt, usually with a
  // sample image). They are a real category in the database, so the library
  // needs an entry for them or they can only be reached through "all".
  "Prompts",
  // Arabic calligraphy. Empty until the first piece is published, and the
  // sidebar only lists categories that hold something, so nothing appears
  // before then.
  "Calligraphy",
  // Raw transparent PNG cut-outs. The deployed build lists this category, and
  // it is excluded from "all" on purpose, so it is listed here too.
  "png",
];

export const CATEGORY_AR: Record<ResourceCategory, string> = {
  Fonts: "خطوط",
  Mockups: "موك أب",
  Icons: "أيقونات",
  Textures: "خامات",
  Templates: "قوالب",
  "UI Kits": "واجهات",
  Illustrations: "رسومات",
  Presets: "بريستات",
  Prompts: "برومبتات",
  Calligraphy: "مخطوطات",
  // Live build labels this category with the raw key, so it stays as-is.
  png: "png",
};

export const RESOURCES: Resource[] = [
  {
    id: "modern-logo-mockup",
    title: "Modern Logo Mockup",
    category: "Mockups",
    type: "PSD",
    descAr:
      "مجموعة موك أب احترافية لعرض الشعارات على خلفيات ومواد مختلفة، بجودة عالية وطبقات قابلة للتعديل بالكامل.",
    descEn:
      "A professional mockup set for presenting logos on different surfaces and materials, high resolution with fully editable smart layers.",
    previewImage: null,
    assetCount: 500,
    downloadUrl: null,
    previewUrl: null,
    featured: true,
    createdAt: "2026-08-28",
    tags: ["logo", "branding", "شعار", "هوية", "موك اب", "presentation"],
  },
  {
    id: "arabic-display-fonts",
    title: "Arabic Display Fonts Pack",
    category: "Fonts",
    type: "OTF",
    descAr:
      "حزمة خطوط عربية عرضية مناسبة للعناوين، البوسترات والهويات البصرية، بأوزان متعددة تدعم التشكيل.",
    descEn:
      "An Arabic display font pack for headlines, posters and visual identities, with multiple weights and diacritics support.",
    previewImage: null,
    assetCount: 42,
    downloadUrl: null,
    previewUrl: null,
    featured: true,
    createdAt: "2026-08-20",
    tags: ["font", "typography", "خط", "خطوط", "عربي", "تايبوجرافي"],
  },
  {
    id: "line-icons-essentials",
    title: "Line Icons Essentials",
    category: "Icons",
    type: "SVG",
    descAr: "مجموعة أيقونات Line نظيفة ومتناسقة بحجم شبكي واحد، مناسبة للويب وتطبيقات الموبايل.",
    descEn: "A clean, consistent line-icon set built on a single grid, ready for web and mobile apps.",
    previewImage: null,
    assetCount: 1200,
    downloadUrl: null,
    previewUrl: null,
    featured: false,
    createdAt: "2026-08-15",
    tags: ["icons", "أيقونات", "ui", "svg", "outline"],
  },
  {
    id: "paper-grain-textures",
    title: "Paper & Grain Textures",
    category: "Textures",
    type: "JPG",
    descAr: "خامات ورق وحبيبات طبيعية بدقة عالية لإضافة إحساس مطبوع وواقعي لتصميماتك.",
    descEn: "High-resolution paper and grain textures that add a printed, tactile feel to your designs.",
    previewImage: null,
    assetCount: 80,
    downloadUrl: null,
    previewUrl: null,
    featured: false,
    createdAt: "2026-08-10",
    tags: ["texture", "grain", "خامات", "ورق", "print", "noise"],
  },
  {
    id: "social-media-templates",
    title: "Social Media Templates",
    category: "Templates",
    type: "PSD",
    descAr:
      "قوالب سوشيال ميديا جاهزة بمقاسات Instagram وFacebook وStories، منظمة وسهلة التعديل.",
    descEn:
      "Ready-made social templates in Instagram, Facebook and Stories sizes — organized and easy to edit.",
    previewImage: null,
    assetCount: 120,
    downloadUrl: null,
    previewUrl: null,
    featured: true,
    createdAt: "2026-08-05",
    tags: ["social", "instagram", "سوشيال", "قوالب", "post", "stories"],
  },
  {
    id: "dashboard-ui-kit",
    title: "Dashboard UI Kit",
    category: "UI Kits",
    type: "FIG",
    descAr: "UI Kit كامل للوحات التحكم يشمل مكونات، شارتس، جداول وStyles جاهزة للاستخدام.",
    descEn: "A complete dashboard UI kit with components, charts, tables and ready-to-use styles.",
    previewImage: null,
    assetCount: 240,
    downloadUrl: null,
    previewUrl: null,
    featured: false,
    createdAt: "2026-07-30",
    tags: ["ui", "figma", "dashboard", "واجهات", "components", "ux"],
  },
  {
    id: "flat-illustrations-pack",
    title: "Flat Illustrations Pack",
    category: "Illustrations",
    type: "AI",
    descAr: "رسومات Flat vector قابلة للتعديل بالكامل، مناسبة للمواقع، العروض والمحتوى التعليمي.",
    descEn: "Fully editable flat vector illustrations for websites, presentations and educational content.",
    previewImage: null,
    assetCount: 60,
    downloadUrl: null,
    previewUrl: null,
    featured: false,
    createdAt: "2026-07-22",
    tags: ["illustration", "vector", "رسومات", "فيكتاريو", "flat"],
  },
  {
    id: "cinematic-photo-presets",
    title: "Cinematic Photo Presets",
    category: "Presets",
    type: "XMP",
    descAr: "بريستات لايت روم بإحساس سينمائي متوازن، تصلح لتصوير المنتجات والبورتريه.",
    descEn: "Balanced cinematic Lightroom presets that work for product and portrait photography.",
    previewImage: null,
    assetCount: 25,
    downloadUrl: null,
    previewUrl: null,
    featured: false,
    createdAt: "2026-07-18",
    tags: ["preset", "lightroom", "بريست", "تعديل", "photo", "color grading"],
  },
];

export function getResource(id: string): Resource | undefined {
  return RESOURCES.find((r) => r.id === id);
}

export function formatAssetCount(n: number): string {
  return n >= 100 ? `+${n}` : `${n}`;
}

export type SortKey = "newest" | "oldest" | "likes" | "downloads" | "saves" | "az";

export interface ResourceStatsMaps {
  likes: Record<string, number>;
  saves: Record<string, number>;
  downloads: Record<string, number>;
}

export function filterResources(
  list: Resource[],
  {
    query,
    category,
    profession,
  }: { query: string; category: ResourceCategory | "all"; profession?: string | "all" },
): Resource[] {
  const q = query.trim().toLowerCase();
  return list.filter((r) => {
    if (category !== "all" && r.category !== category) return false;
    if (profession && profession !== "all" && (r.ownerProfession ?? "") !== profession)
      return false;
    if (!q) return true;
    const haystack = [
      r.title,
      r.type,
      r.category,
      CATEGORY_AR[r.category],
      r.descAr,
      r.descEn,
      ...r.tags,
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function sortResources(
  list: Resource[],
  key: SortKey,
  stats?: ResourceStatsMaps,
): Resource[] {
  const out = [...list];
  if (key === "newest") out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (key === "oldest") out.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  if (key === "likes") out.sort((a, b) => (stats?.likes[b.id] ?? 0) - (stats?.likes[a.id] ?? 0));
  if (key === "saves") out.sort((a, b) => (stats?.saves[b.id] ?? 0) - (stats?.saves[a.id] ?? 0));
  if (key === "downloads")
    out.sort((a, b) => (stats?.downloads[b.id] ?? 0) - (stats?.downloads[a.id] ?? 0));
  if (key === "az") out.sort((a, b) => a.title.localeCompare(b.title));
  return out;
}

export function formatFileSize(bytes?: number): string | null {
  if (!bytes || bytes <= 0) return null;
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Professions of resource publishers actually present in the catalogue. */
export function resourceProfessions(list: Resource[]): string[] {
  const set = new Set<string>();
  for (const r of list) if (r.ownerProfession) set.add(r.ownerProfession);
  return [...set].sort((a, b) => a.localeCompare(b));
}

/** Compact catalogue summary passed to Vektario AI so it answers from real data. */
export function resourcesSummaryForAI(): string {
  const byCat = CATEGORIES.map((c) => {
    const items = RESOURCES.filter((r) => r.category === c);
    if (!items.length) return null;
    return `- ${c} (${CATEGORY_AR[c]}): ${items
      .map((r) => `${r.title} [${r.type}, ${formatAssetCount(r.assetCount)} assets]`)
      .join("; ")}`;
  })
    .filter(Boolean)
    .join("\n");
  return byCat;
}
