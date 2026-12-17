/**
 * Arabic-aware search: tokens, spelling variants, synonyms and relevance.
 *
 * Ported line for line from the live worker build
 * (_ssr/resourceCatalog.functions-CUzNHEbZ.mjs, worker `vector`), so the same
 * query scores the same here as it does in production. Pure functions only:
 * no DB, no storage, so the parity script can drive them directly.
 *
 * TRAP - the edge layer reads this response by text shape.
 * The live worker `vektario` in front of `vector` intercepts the library
 * server-function POST, pulls the item array out of the response body with a
 * regex over the raw text (`mkArrRange`), then fans out pages and re-ranks the
 * merged items itself. It does not parse the payload structurally.
 * So any change to the shape of the catalog response (the `{"t":0,"s":n}`
 * stream wrapper, the array position, the field names it splits on) has to be
 * made in both places, or the edge rewrite silently degrades to unranked
 * results. Change the payload here only together with the proxy.
 */

/** The fields the scorer reads. `Resource` satisfies this structurally. */
export interface SearchText {
  title: string;
  category: string;
  type: string;
  descAr: string | null;
  descEn: string | null;
  tags: string[];
  /** internal search text, filled in by itemSearchText() */
  _tp?: string;
  _dp?: string;
  _ti?: string;
  _sw?: string[];
}

/** Synonym groups: one line per concept, comma separated, Arabic and English together. */
const SYN_GROUPS: string[][] = [
  "phone,phones,iphone,smartphone,mobile,cellphone,apple phone,ايفون,آيفون,ايفونات,موبايل,موبيل,هاتف,جوال,تليفون,تلفون,سمارت فون",
  "coffee,cafe,coffe,espresso,latte,cappuccino,cup,mug,قهوة,قهوه,كوفي,كافيه,كوفى,كوب,كباية,فنجان,مج,اسبريسو",
  "letter,letters,alphabet,character,characters,حرف,حروف,احرف,أحرف,ابجدية,أبجدية,هجاء",
  "laptop,macbook,notebook,computer,pc,لابتوب,لاب توب,ماك بوك,كمبيوتر,حاسوب,كمبيوتر محمول",
  "tablet,ipad,tab,تابلت,ايباد,آيباد",
  "watch,smartwatch,clock,ساعة,ساعه,ساعات,ساعة ذكية",
  "box,packaging,package,carton,علبة,علبه,صندوق,كرتونة,تغليف,عبوة",
  "card,cards,business card,credit card,كارت,كروت,بطاقة,بطاقات,بيزنس كارد",
  "logo,logos,brand,branding,شعار,لوجو,لوغو,علامة تجارية,براند",
  "book,books,magazine,كتاب,كتب,مجلة,دفتر",
  "shadow,shadows,shade,shading,dark,ظل,ظلال,ضل,عتمة,drop shadow,سيلويت",
  "light,lights,sunlight,sun,sunshine,sunbeam,glow,ray,rays,beam,bright,ضوء,اضاءة,نور,شمس,اشعة,شعاع,اضوية,لمعان",
  "window,windows,pane,panes,glass,شباك,شبابيك,نافذة,نوافذ,زجاج",
  "blinds,blind,curtain,curtains,shutter,jalousie,شتاير,شتايرا,ستاير,ستارة,ستائر,خطوط ضوء",
  "bird,birds,flock,sparrow,dove,pigeon,eagle,طير,طيور,عصفور,عصافير,حمامة,نسر,طايره,طائر",
  "wing,wings,fly,flying,جناح,اجنحة",
  "leaf,leaves,foliage,ورق شجر,اوراق,ورقة شجر",
  "tree,trees,شجر,شجرة,اشجار",
  "branch,غصن,فرع",
  "plant,plants,نبات,نباتات",
  "overlay,overlays,layer,effect,effects,texture,textures,اوفرلاي,طبقة,طبقات,تاثير,تأثير,خامة,تكستشر",
  "mockup,mockups,mock-up,mock up,model,template,موك اب,موكاب,موك,نموذج,قالب,تصميم تجريبي",
  "font,fonts,typeface,typography,lettering,خط,خطوط,فونت,فونتات,حروف,تايبوجرافي",
  "icon,icons,symbol,glyph,pictogram,ايقونة,ايقونات,أيقونة,أيقونات,رموز,ايكون",
  "flower,flowers,floral,bloom,blossom,ورد,وردة,زهرة,زهور,ورود",
  "rose,roses,وردة جورية",
  "star,stars,نجمة,نجوم,نجم",
  "heart,hearts,romantic,valentine,قلب,قلوب,رومانسي",
  "arrow,arrows,pointer,direction,سهم,اسهم,أسهم,اتجاه",
  "frame,frames,border,borders,outline,اطار,إطار,اطارات,برواز,حدود",
  "pattern,patterns,seamless,tile,repeat,ornament,نمط,انماط,باترن,زخرفة,زخارف,تكرار",
  "background,backgrounds,backdrop,wallpaper,bg,خلفية,خلفيات,باكجراوند,ورق حائط",
  "gradient,gradients,blend,fade,تدرج,تدرجات,جراديانت",
  "shape,shapes,geometric,geometry,شكل,اشكال,أشكال,هندسي,هندسة",
  "circle,دايرة,دائرة",
  "square,مربع",
  "triangle,مثلث",
  "animal,animals,pet,wildlife,حيوان,حيوانات",
  "cat,cats,kitten,kitty,قطة,قطط,قط,بسه",
  "dog,dogs,puppy,كلب,كلاب",
  "car,cars,vehicle,auto,truck,سيارة,سيارات,عربية,مركبة",
  "food,meal,طعام,اكل,أكل,وجبة",
  "burger,برجر",
  "pizza,بيتزا",
  "fruit,فاكهة,فواكه",
  "vegetable,خضار,خضروات",
  "restaurant,مطعم",
  "coffee,قهوة",
  "tea,شاي",
  "cup,mug,ceramic,كوب,فنجان,مج,سيراميك",
  "drink,beverage,مشروب",
  "box,boxes,carton,صندوق,علبة,علب,كرتونة",
  "package,packaging,parcel,تغليف",
  "gift,هدية",
  "bag,bags,shopping,tote,handbag,كيس,شنطة,شنط,حقيبة",
  "logo,logos,brand,branding,identity,emblem,badge,لوجو,شعار,شعارات,هوية,علامة",
  "card,cards,business card,visiting card,namecard,كارت,كروت,بطاقة,بطاقات,كارد",
  "poster,posters,flyer,banner,billboard,signage,بوستر,ملصق,بنر,لافتة,يافطة,اعلان,إعلان",
  "flag,flags,country,nation,علم,اعلام,أعلام,دولة,دول",
  "cloud,clouds,sky,weather,سحاب,سحابة,غيمة,غيوم,سما,سماء,طقس",
  "moon,night,crescent,قمر,ليل,هلال",
  "fire,flame,burn,نار,لهب,حريق",
  "water,rain,wave,sea,ocean,ماء,مياه,مطر,موج,بحر,قطرة",
  "arabic,arabian,islamic,calligraphy,عربي,عربية,اسلامي,إسلامي,خط عربي,مخطوطة",
  "paper,sheet,document,ورقة,مستند,ملف",
  "phone,mobile,smartphone,iphone,android,موبايل,جوال,تليفون,هاتف",
  "computer,laptop,desktop,macbook,imac,لابتوب,كمبيوتر,حاسوب",
  "shirt,tshirt,t-shirt,apparel,clothes,clothing,hoodie,تيشيرت,قميص,ملابس,هودي,هدوم",
  "illustration,illustrations,drawing,رسم,رسمة,رسومات,توضيحي",
  "people,person,man,woman,human,ناس,شخص,رجل,امرأة,بنت,ولد,انسان",
  "money,cash,currency,coin,dollar,فلوس,نقود,عملة,جنيه,دولار,عملات",
  "stamp,stamps,seal,postmark,ختم,اختام,أختام,طابع",
  "ornament,ornaments,decoration,decorative,swirl,vintage,زخرفة,زخارف,تزيين,ديكور,كلاسيك",
  "game,games,gaming,pixel,retro,8bit,لعبة,العاب,ألعاب,بكسل",
  "button,buttons,ui,interface,gui,زر,ازرار,أزرار,واجهة",
  "transparent,transparency,alpha,cutout,شفاف,شفافة,بدون خلفية,خلفية شفافة",
  "soft,faint,subtle,blur,blurred,ناعم,خفيف,باهت,ضبابي,مموه",
  "warm,golden,gold,orange,yellow,دافي,دافئ,ذهبي,ذهب,اصفر,برتقالي",
  "long,diagonal,streak,stripe,stripes,طويل,قطري,شريط,شرايط",
  "ground,floor,contact,grounded,ارض,أرض,ارضية,تحت",
  "corner,vignette,rounded,ركن,كورنر,حواف,حافة",
  "dapple,dappled,spots,bokeh,sparkle,نقاط,بقع,لمعة,بوكيه",
  "mug,cup,ceramic,كوب,مج,سيراميك",
  "billboard,street,outdoor,لافتة,اعلان,طريق,شارع",
  "book,books,magazine,cover,كتاب,كتب,مجلة,غلاف,دفتر",
  "social,instagram,facebook,post,story,سوشيال,انستجرام,فيسبوك,بوست,ستوري",
  "tool,tools,gear,settings,wrench,اداة,أدوات,ترس,اعدادات",
  "music,audio,sound,headphone,موسيقى,صوت,سماعة,اغنية",
  "school,education,study,student,pencil,مدرسة,تعليم,دراسة,طالب,قلم",
  "house,home,building,architecture,بيت,منزل,بيوت,مبنى,عمارة",
  "city,town,urban,skyline,مدينة,مدن,سكاي لاين",
].map((g) =>
  g
    .split(",")
    .map((w) => w.trim())
    .filter(Boolean),
);

/** Folds Arabic spelling variants so "ايفون" and "آيفون" compare equal. */
export function normAr(s: string): string {
  return String(s || "")
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي");
}

const SYN_N = SYN_GROUPS.map((g) => g.map(normAr));

/** Bounded Levenshtein: gives up as soon as it is clear the distance exceeds `max`. */
function lev(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let mn = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      cur[j] = v;
      if (v < mn) mn = v;
    }
    if (mn > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** Every spelling of one query token: the token itself, without "ال", and its synonyms. */
export function expandToken(t: string): string[] {
  const alts = new Set([t]);
  if (t.startsWith("ال") && t.length > 4) alts.add(t.slice(2));
  for (const g of SYN_N) {
    let hit = false;
    for (const w of g) {
      if (
        w === t ||
        (t.length >= 3 &&
          w.length >= 3 &&
          ((t.length >= 4 && w.startsWith(t)) || (t.startsWith(w) && t.length - w.length <= 2)))
      ) {
        hit = true;
        break;
      }
    }
    if (hit) for (const w of g) alts.add(w);
  }
  return [...alts];
}

function baseClean(s: string): string {
  return normAr(s).replace(/[^\p{L}\p{N}]+/gu, " ");
}

/** Pre-computes the three search texts once per resource. */
function itemSearchText(r: SearchText): void {
  if (r._tp) return;
  const first = (x: string | null) => String(x || "").split(/[.\n]/)[0];
  const strong = [
    r.title,
    ...r.tags,
    r.type,
    r.category,
    (globalThis as { __CAR?: Record<string, string> }).__CAR?.[r.category],
    first(r.descAr),
    first(r.descEn),
  ].join(" ");
  const weak = [r.descAr, r.descEn].join(" ");
  r._tp = ` ${baseClean(strong)} `;
  r._dp = ` ${baseClean(weak)} `;
  r._ti = ` ${baseClean(r.title)} `;
  r._sw = [
    ...new Set(
      baseClean(r.title)
        .split(" ")
        .filter((w) => w.length >= 4),
    ),
  ];
}

export interface QueryToken {
  t: string;
  alts: string[];
}

/** Relevance of one resource for one query. 0 means "no match at all". */
export function smartScore(r: SearchText, qTokens: QueryToken[]): number {
  itemSearchText(r);
  const CAR = (globalThis as { __CAR?: Record<string, string> }).__CAR;
  let score = 0;
  for (const qt of qTokens) {
    let best = 0;
    for (const a of qt.alts) {
      if (!a) continue;
      const w = ` ${a} `;
      const isExact = a === qt.t;
      if (r._ti!.includes(w)) best = Math.max(best, isExact ? 10 : 8);
      else if (a.length >= 3 && r._ti!.includes(` ${a}`)) best = Math.max(best, isExact ? 7 : 5);
      else if (r._tp!.includes(w)) best = Math.max(best, isExact ? 5 : 4);
      else if (a.length >= 4 && r._tp!.includes(` ${a}`)) best = Math.max(best, 3);
      else if (a.length >= 3 && r._dp!.includes(w)) best = Math.max(best, 1);
      // Two-character terms: Arabic is full of two-letter prefixes ("مو" for
      // mockup, "تص" for design) and they are almost never whole words, so the
      // whole-word rules above rejected every row and a short query looked like
      // an empty library. A word-start match is the honest reading of a
      // two-character prefix, scored low so it never outranks a real word.
      else if (a.length === 2 && (r._ti!.includes(` ${a}`) || r._tp!.includes(` ${a}`) || r._dp!.includes(` ${a}`)))
        best = Math.max(best, isExact ? 3 : 2);
    }
    if (!best && qt.t.length >= 5) {
      const max = qt.t.length >= 8 ? 2 : 1;
      for (const w of r._sw!) {
        if (w[0] === qt.t[0] && lev(qt.t, w, max) <= max) {
          best = 2;
          break;
        }
      }
    }
    if (!best) return 0;
    score += best;
  }

  const phrase = qTokens.map((t) => t.t).join(" ");
  if (
    qTokens.some((t) =>
      [t.t, ...t.alts].some(
        (a) => a && (r._ti!.includes(` no ${a}`) || r._ti!.includes(` without ${a}`)),
      ),
    )
  ) {
    score = Math.max(1, score - 14);
  }
  if (r._ti!.includes(` ${phrase} `)) score += 6;
  else if (r._ti!.includes(` ${phrase}`)) score += 3;

  // Category boost: a row that IS in the category the user named beats a row
  // that merely mentions the word. Searching a category name used to rank rows
  // whose titles happened to carry the word above the actual category, which
  // made the library look like it had no category at all. Kept smaller than a
  // whole-title match (10) so an exact title hit still wins.
  const catKey = baseClean(r.category || "");
  const catLabel = baseClean(CAR?.[r.category] || "");
  if (catKey || catLabel) {
    for (const qt of qTokens) {
      const cands = [qt.t, ...qt.alts].map((a) => baseClean(a)).filter(Boolean);
      if (cands.some((c) => c === catKey || (catLabel && c === catLabel))) {
        score += 4;
        break;
      }
    }
  }
  return score;
}

/** All Arabic spellings of a word (ا/أ/إ/آ, ي/ى/ئ, ه/ة, و/ؤ). */
export function arVariants(s: string): string[] {
  if (!/[\u0600-\u06FF]/.test(s)) return [s];
  const groups: Record<string, string> = { ا: "اأإآ", ي: "يىئ", ه: "هة", و: "وؤ" };
  let out = [""];
  for (const ch of s) {
    const opts = groups[ch] ? [...groups[ch]] : [ch];
    const next: string[] = [];
    for (const p of out) for (const o of opts) next.push(p + o);
    out = next;
    if (out.length > 16) return [s];
  }
  return [...new Set(out)];
}

export function orEscape(s: string): string {
  return s.replace(/[%_*,()."\\]/g, "");
}

/**
 * The `or=(...)` terms for the DB pre-filter: every token's synonyms and Arabic
 * spellings against title, Arabic description, English description and type.
 * Capped at 90 terms, exactly as the live build does.
 */
export function buildSearchTerms(qTokens: QueryToken[]): string[] {
  const terms: string[] = [];
  const seen = new Set<string>();
  for (const { t, alts } of qTokens) {
    const variants = new Set<string>();
    for (const a of [t, ...alts]) for (const v of arVariants(a)) variants.add(v);
    for (const v of variants) {
      const esc = orEscape(v);
      if (esc.length < 2) continue;
      for (const fld of ["title", "description_ar", "description_en", "type"]) {
        const term = fld + ".ilike.*" + esc + "*";
        if (!seen.has(term)) {
          seen.add(term);
          terms.push(term);
        }
        if (terms.length >= 90) break;
      }
      if (terms.length >= 90) break;
    }
    if (terms.length >= 90) break;
  }
  return terms;
}
