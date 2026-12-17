import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type Lang = "ar" | "en";

const STORAGE_KEY = "vector.lang";

const ar = {
  // ===== Navbar / menu =====
  "nav.mainAria": "التنقل الرئيسي",
  "nav.privacy": "سياسة الخصوصية",
  "nav.terms": "شروط الاستخدام",
  "nav.menuAria": "القائمة",
  "nav.menu": "القائمة",
  "nav.home": "الرئيسية",
  "nav.howItWorks": "كيف يعمل؟",
  "nav.whatWeOffer": "ماذا نقدم؟",
  "nav.contact": "تواصل معنا",
  "nav.about": "عن المنصة",
  "nav.langAria": "تغيير اللغة",
  "nav.logoAlt": "فيكتاريو",

  // ===== Contact dialog =====
  "contact.title": "تواصل معنا",
  "contact.desc": "نسعد بتواصلك معنا في أي وقت.",
  "contact.email": "البريد الإلكتروني",
  "contact.telegram": "التليجرام",
  "contact.support": "الدعم وإزالة المحتوى",

  // ===== About dialog =====
  "about.title": "عن فيكتاريو",
  "about.body":
    "Vektario هي منصة ذكية للمصممين تجمع الأدوات الأساسية في مكان واحد لمساعدتهم على تسعير المشاريع، تطوير الأفكار، اختيار الألوان، وتحسين تجربة العمل الإبداعي بسرعة واحترافية.",
  "about.disclaimerTitle": "إخلاء مسؤولية",
  "about.d1": "النتائج والاقتراحات المقدمة داخل المنصة هي أدوات مساعدة فقط.",
  "about.d2": "الأسعار والتوصيات قد تختلف حسب نوع المشروع والسوق والخبرة.",
  "about.d3": "يتحمل المستخدم مسؤولية اتخاذ القرار النهائي بناءً على احتياجاته الخاصة.",
  "about.version": "Version 1.0 — Made with ❤️ for Designers",

  // ===== Footer / errors =====
  "footer.navAria": "روابط التذييل",
  "footer.rights": "© 2026 فيكتاريو. جميع الحقوق محفوظة.",
  "footer.support": "الدعم وإزالة المحتوى",
  "nf.title": "الصفحة غير موجودة",
  "nf.desc": "الرابط الذي تبحث عنه لم يعد متاحاً أو تم نقله.",
  "nf.back": "العودة للرئيسية",
  "err.title": "حدث خطأ غير متوقع",
  "err.desc": "يمكنك إعادة المحاولة أو العودة للصفحة الرئيسية.",
  "err.retry": "إعادة المحاولة",
  "err.home": "الرئيسية",

  // ===== Landing =====
  "home.badge": "ارتقِ بتصميمك إلى مستوى جديد",
  "home.desc":
    "منصة متكاملة للمصممين تجمع أدوات ذكية وموارد إبداعية في مكان واحد لتساعدك على إنجاز مشاريعك بشكل أسرع واحترافي.",
  "home.cta1": "جرّب Vektario الآن",
  "home.cta2": "كيف يعمل؟",
  "home.soon": "قريبًا",
  "home.closeAria": "إغلاق",
  "tool.calc.title": "حاسبة أسعار المشاريع",
  "tool.calc.desc":
    "احسب السعر المناسب لمشروعك بسهولة بناءً على نوع التصميم، وقت العمل، مستوى خبرتك ومتطلبات المشروع.",
  "tool.calc.action": "احسب السعر",
  "tool.colors.title": "عجلة الألوان",
  "tool.colors.action": "اكتشف الألوان",
  "tool.colors.desc":
    "أنشئ مجموعات ألوان متناسقة واحترافية واكتشف أفضل التوليفات المناسبة لتصميمك.",
  "tool.ai.title": "Vektario AI",
  "tool.ai.desc":
    "مساعدك الذكي للمصممين للأفكار، والبرومبتات، والتصميم، والبراندنج وحل المشكلات الإبداعية.",
  "tool.lib.title": "مكتبة الموارد",
  "tool.lib.desc":
    "اكتشف ملفات PSD وMockups وFonts وموارد جاهزة تساعدك على تنفيذ أفكارك ومشاريعك بشكل أسرع.",
  "soon.colors.title": "عجلة الألوان قريبًا",
  "soon.colors.desc": "نعمل حاليًا على تطوير تجربة ألوان احترافية للمصممين. ترقبها قريبًا.",
  "soon.ai.title": "Vektario AI قريبًا",
  "soon.ai.desc": "مساعدك الذكي للتصميم والأفكار الإبداعية سيكون متاحًا قريبًا.",
  "soon.lib.title": "مكتبة الموارد قريبًا",
  "soon.lib.desc": "نعمل على تجهيز مكتبة متكاملة من الموارد والملفات التي يحتاجها المصمم.",

  // ===== Resources Library =====
  "tool.lib.action": "تصفح المكتبة",
  "lib.title": "مكتبة الموارد",
  "lib.desc":
    "موارد جاهزة للمصممين: خطوط، موك أب وأيقونات — كلها في مكان واحد.",
  "lib.searchPlaceholder": "ابحث عن مورد، تصنيف أو كلمة مفتاحية…",
  "lib.all": "الكل",
  "lib.featured": "موارد مميزة",
  "lib.allResources": "كل الموارد",
  "lib.sort": "ترتيب",
  "lib.sort.best": "الأفضل",
  "lib.sort.newest": "الأحدث",
  "lib.sort.assets": "عدد الملفات",
  "lib.sort.az": "أبجديًا",
  "lib.assets": "ملف",
  "lib.assetsCount": "عدد الملفات",
  "lib.fav": "المفضلة",
  "lib.emptyTitle": "لا توجد نتائج مطابقة",
  "lib.emptyDesc": "جرّب كلمة بحث أخرى أو اختر تصنيفًا مختلفًا.",
  "lib.back": "رجوع للمكتبة",
  "lib.type": "الصيغة",
  "lib.category": "التصنيف",
  "lib.description": "الوصف",
  "lib.download": "تحميل",
  "lib.preview": "معاينة",
  "lib.sort.oldest": "الأقدم",
  "lib.sort.likes": "الأكثر إعجابًا",
  "lib.sort.downloads": "الأكثر تنزيلًا",
  "lib.sort.saves": "الأكثر حفظًا",
  "lib.like": "إعجاب",
  "lib.save": "حفظ",
  "lib.saved": "محفوظ",
  "lib.likes": "إعجاب",
  "lib.saves": "حفظ",
  "lib.downloads": "تنزيل",
  "lib.allProfessions": "كل التخصصات",
  "lib.profession": "التخصص",
  "lib.teamName": "فريق فيكتاريو",
  "lib.teamRole": "فريق المحتوى",
  "lib.publishedBy": "الناشر",
  "lib.addedOn": "تاريخ الإضافة",
  "lib.fileSize": "حجم الملف",
  "lib.downloadUnavailable": "التنزيل غير متاح لهذا المورد بعد",

  // ===== Vektario AI =====
  "tool.ai.action": "تحدث مع Vektario",
  "vai.title": "Vektario AI",
  "vai.subtitle": "مساعدك الذكي، أقدر أساعدك في أي شئ يخص مجال التصميم.",
  "vai.newChat": "محادثة جديدة",
  "vai.history": "المحادثات",
  "vai.emptyTitle": "مرحبًا، أنا Vektario 👋",
  "vai.emptyDesc": "مساعدك الذكي، أقدر أساعدك في أي شئ يخص مجال التصميم.",
  "vai.confirmTitle": "هل تريد بدء محادثة جديدة؟",
  "vai.confirmDesc": "ملاحظة: سيتم حذف المحادثة الحالية.",
  "vai.confirmOk": "تأكيد",
  "vai.confirmBack": "رجوع",
  "vai.placeholder": "كيف يمكنني مساعدتك اليوم؟",
  "vai.send": "إرسال",
  "vai.upload": "رفع صورة",
  "vai.remove": "إزالة الصورة",
  "vai.thinking": "فيكتاريو بيفكر…",
  "vai.error": "حصلت مشكلة وأنا برد عليك 😅 جرّب تبعت الرسالة تاني.",
  "vai.timeout": "الرد اتأخر أكتر من اللازم فوقفت الانتظار عشان ما أسيبكش مستني. جرّب تبعت الرسالة تاني.",
  "vai.retry": "إعادة المحاولة",
  "vai.copy": "نسخ الرد",
  "vai.react": "إضافة إيموجي",
  "vai.reacted": "الإيموجي بتاعك",
  "vai.reactErr": "مش قادر أحفظ الإيموجي دلوقتي. جرّب تاني.",
  "vai.copied": "تم نسخ الرد",
  "vai.copyPrompt": "نسخ الـPrompt",
  "vai.promptCopied": "تم النسخ",
  "vai.imgTooLarge": "الصورة كبيرة أوي، أقصى حجم 8 ميجابايت.",
  "vai.imgOnly": "الملف اللي رفعته لازم يكون صورة.",
  "vai.you": "أنت",
  "vai.noteImg": "Vektario يحلل الصور ولا يقوم بتوليدها.",

  // ===== How it works =====
  "hiw.badge": "مصمم خصيصًا للمصممين",
  "hiw.title1": "كيف يعمل",
  "hiw.title2": "؟",
  "hiw.desc":
    "كل ما يحتاجه المصمم لإنجاز مشاريعه، من الفكرة والتسعير إلى الألوان والموارد — في منصة واحدة.",
  "hiw.intro.title": "من الفكرة إلى التصميم النهائي",
  "hiw.intro.desc":
    "Vektario يجمع أهم الأدوات التي يحتاجها المصمم في مكان واحد، لتقليل الوقت الذي تقضيه في البحث بين الأدوات والمواقع المختلفة، والتركيز أكثر على الإبداع وإنجاز المشروع.",
  "hiw.steps.title": "خطوات استخدام Vektario",
  "hiw.tools.title": "ماذا يقدم لك Vektario؟",
  "hiw.tools.sub": "ستة أجزاء تعمل فعليًا في الموقع الآن، وده اللي بيوصلك من كل جزء.",
  "hiw.video.title": "شاهد Vektario أثناء العمل",
  "hiw.video.sub": "شاهد تجربة سريعة توضح كيف يمكن لـVektario أن يساعدك في مختلف مراحل مشروعك.",
  "hiw.video.playAria": "تشغيل الفيديو",
  "hiw.video.thumbAlt": "معاينة فيديو منصة Vektario",
  "hiw.why.title": "لماذا تستخدم Vektario؟",
  "hiw.cta.title": "جاهز تجعل Vektario جزءًا من طريقة عملك؟",
  "hiw.cta.desc": "ابدأ باستخدام أدوات Vektario واكتشف طريقة جديدة للعمل كمصمم.",
  "hiw.cta.btn": "جرّب Vektario الآن",
  "hiw.s1.t": "ابدأ مشروعك",
  "hiw.s1.d":
    "ابدأ بفكرة مشروعك وحدد ما تريد تنفيذه، سواء كان شعارًا، هوية بصرية، منشورًا، إعلانًا أو أي مشروع إبداعي آخر.",
  "hiw.s2.t": "حلّل فكرتك",
  "hiw.s2.d":
    "استخدم أداة التحليل الفوري للحصول على فهم أوضح للمشروع ومتطلباته، وتحويل الفكرة الأولية إلى اتجاه أكثر وضوحًا.",
  "hiw.s3.t": "احسب السعر",
  "hiw.s3.d":
    "استخدم حاسبة الأسعار لتقدير قيمة مشروعك بطريقة تساعدك على تحديد سعر احترافي يناسب حجم العمل ومتطلباته.",
  "hiw.s4.t": "اختر ألوانك",
  "hiw.s4.d":
    "استخدم عجلة الألوان لإنشاء مجموعات لونية متناسقة واكتشاف تركيبات تساعدك على بناء تصميم أكثر احترافية.",
  "hiw.s5.t": "تحدث مع Vektario AI",
  "hiw.s5.d":
    "عندما تحتاج إلى فكرة أو اقتراح أو مساعدة، تحدث مع Vektario AI، مساعدك الذكي المتخصص في التصميم، للحصول على أفكار وحلول وتوجيهات تساعدك أثناء العمل.",
  "hiw.s6.t": "اكتشف الموارد",
  "hiw.s6.d":
    "استكشف مكتبة Vektario للوصول إلى الملفات والـPSD والـMockups والموارد الجاهزة التي يمكن أن تساعدك في تنفيذ وتطوير مشاريعك.",
  "hiw.s7.t": "أنجز مشروعك",
  "hiw.s7.d":
    "بعد أن تجمع أفكارك وألوانك ومواردك وتحدد السعر المناسب، أصبح لديك كل ما تحتاجه لتطوير مشروعك وإنجازه بشكل أسرع وأكثر احترافية.",
  "hiw.t1.t": "تحليل فوري",
  "hiw.t1.d": "حوّل فكرة مشروعك إلى تصور أوضح يساعدك على البدء بثقة.",
  "hiw.t2.t": "حاسبة الأسعار",
  "hiw.t2.d": "اعرف السعر المناسب لمشروعك بناءً على تفاصيل العمل.",
  "hiw.t3.t": "عجلة الألوان",
  "hiw.t3.d": "اكتشف وانشئ مجموعات ألوان متناسقة لمشاريعك.",
  "hiw.t4.t": "Vektario AI",
  "hiw.t4.d": "مساعد ذكي يساعدك في الأفكار والتصميم والبرومبتات والمزيد.",
  "hiw.t5.t": "مكتبة الموارد",
  "hiw.t5.d": "ملفات وPSD وMockups وموارد جاهزة تساعدك على تنفيذ أفكارك.",
  "hiw.w1.t": "كل شيء في مكان واحد",
  "hiw.w1.d": "بدل التنقل بين عشرات المواقع والأدوات، اجمع أهم احتياجاتك داخل Vektario.",
  "hiw.w2.t": "مصمم للمصممين",
  "hiw.w2.d": "الأدوات والمحتوى مصممان حول احتياجات المصمم اليومية.",
  "hiw.w3.t": "أسرع في إنجاز المشاريع",
  "hiw.w3.d": "قلل الوقت الضائع في البحث والتنقل وركز على تنفيذ فكرتك.",
  "hiw.w4.t": "يساعدك على الإبداع",
  "hiw.w4.d": "من التسعير والألوان إلى الأفكار والموارد، Vektario موجود لمساعدتك في كل مرحلة.",

  // ===== Calculator =====
  "calc.title1": "حاسبة أسعار",
  "calc.title2": "المشاريع",
  "calc.sub": "املأ التفاصيل وسنقوم بتحليل مشروعك واقتراح سعر عادل بمعادلة ثابتة.",
  "calc.mode.before": "قبل تنفيذ المشروع",
  "calc.mode.after": "بعد تنفيذ المشروع",
  "calc.experience": "مستوى الخبرة",
  "calc.exp.junior": "مبتدئ",
  "calc.exp.mid": "متوسط",
  "calc.exp.senior": "محترف",
  "calc.market": "سوق العميل",
  "calc.market.local": "السوق المحلي",
  "calc.market.gulf": "السوق الخليجي",
  "calc.market.usa": "السوق الأمريكي",
  "calc.market.localShort": "محلي",
  "calc.market.gulfShort": "خليجي",
  "calc.market.usaShort": "أمريكي",
  "calc.projectType": "نوع المشروع",
  "calc.typeHint":
    "إذا لم تختر النوع الصحيح للمشروع، سيقوم الذكاء الاصطناعي بتحديده تلقائيًا بعد تحليل الصورة، وسنقترح عليك تعديله.",
  "calc.hours": "عدد الساعات المتوقعة",
  "calc.hoursPlaceholder": "مثال: 10",
  "calc.hoursHint":
    "اكتب عدد الساعات التي استغرقتها فعليًا في تنفيذ التصميم، لأن السعر يعتمد بشكل مباشر على وقت عملك.",
  "calc.beforeHoursHint":
    "اكتب عدد الساعات التي تتوقع أن تستغرقها في تنفيذ المشروع، لأن السعر يعتمد بشكل مباشر على الوقت المتوقع.",
  "calc.projectDetails": "تفاصيل المشروع",
  "calc.projectDetailsPlaceholder":
    "مثال: لوجو لشركة كذا، عايزه احترافي وبسيط، مع دمج اسم الشركة بشكل مميز...",
  "calc.referenceImage": "إضافة صورة مرجعية (اختياري)",
  "calc.referenceImageHint": "أضف صورة مشابهة لفكرة مشروعك (اختياري)",
  "calc.upload": "صورة أو عينة للتصميم (إلزامي — حتى ٢٠ ميجابايت)",
  "calc.dropTitle": "اسحب وأفلت الصورة هنا",
  "calc.dropSub": "أو انقر للاختيار — الحد الأقصى ٢٠ ميجابايت",
  "calc.previewAlt": "معاينة",
  "calc.removeImage": "إزالة الصورة",
  "calc.err.notImage": "الرجاء رفع ملف صورة صالح.",
  "calc.err.tooBig": "حجم الصورة أكبر من الحد المسموح (٢٠ ميجابايت). الحجم الحالي:",
  "calc.err.noImage":
    "يرجى رفع صورة أو عينة للتصميم أولًا حتى نتمكن من تحليل المشروع وتقديم سعر أكثر دقة.",
  "calc.err.hours": "الرجاء إدخال عدد ساعات صحيح.",
  "calc.err.projectDetails": "تفاصيل المشروع مطلوبة لإكمال حساب السعر.",
  "calc.mismatch.title": "يبدو أن هناك اختلافًا في تفاصيل المشروع",
  "calc.mismatch.body": "أنت اخترت نوع المشروع \"{selected}\"، لكن تفاصيل المشروع تشير إلى أنك تريد تصميم \"{mentioned}\".",
  "calc.mismatch.selected": "نوع المشروع المختار:",
  "calc.mismatch.mentioned": "المذكور في التفاصيل:",
  "calc.mismatch.editDetails": "تعديل التفاصيل",
  "calc.mismatch.changeType": "تغيير نوع المشروع",
  "calc.err.generic": "حدث خطأ غير متوقع.",
  "calc.submit": "احسب السعر",
  "calc.submitting": "جاري الحساب...",
  "calc.reset": "إعادة تعيين",
  "calc.loading": "جارٍ احتساب القيمة التقديرية لتصميمك...",
  "calc.loadingSub": "قد يستغرق الأمر بضع ثوانٍ",
  "calc.detected": "نوع المشروع المكتشف بواسطة الذكاء الاصطناعي",
  "calc.undetected": "غير محدّد",
  "calc.suggest1": "يبدو أن هذا التصميم أقرب إلى",
  "calc.suggest2": "هل تريد استخدام هذا النوع؟",
  "calc.acceptSuggestion": "نعم، استخدم النوع المقترح",
  "calc.keepChoice": "لا، احتفظ باختياري",
  "calc.recommended": "السعر المقترح",
  "calc.min": "الحد الأدنى الآمن",
  "calc.max": "الحد الأعلى المقترح",
  "calc.disclaimer":
    "ملاحظة: هذه الأسعار للمحلات والشركات الصغيرة والمتوسطة، وقد تزيد بشكل ملحوظ عند التعامل مع الشركات الكبيرة أو العلامات التجارية العالمية.",
  "calc.currencyNote":
    "ملاحظة: السعر المعروض بالجنيه المصري. يُنصح بتحويل هذا المبلغ إلى عملة الدولة التي ينتمي إليها العميل قبل إرسال السعر.",
  "calc.convertLink": "تحويل السعر إلى عملة أخرى",
  "calc.analysis": "تحليل التصميم",
  "calc.avgQuality": "متوسط الجودة",
  "calc.reason": "سبب التسعير",
  "calc.downloadPDF": "تحميل PDF",
  "calc.newCalc": "حساب جديد",
  "calc.faq.title1": "أسئلة",
  "calc.faq.title2": "شائعة",
  "calc.faq.sub": "كل ما تحتاج معرفته عن التسعير الاحترافي لمشاريعك.",
  "calc.q": "س",

  // criteria labels
  "crit.جودة التصميم": "جودة التصميم",
  "crit.التوازن البصري": "التوازن البصري",
  "crit.الألوان والهوية": "الألوان والهوية",
  "crit.وضوح المحتوى": "وضوح المحتوى",

  // project types
  "type.تصميم شعار وهوية بصرية": "تصميم شعار وهوية بصرية",
  "type.تصاميم سوشيال ميديا": "تصاميم سوشيال ميديا",
  "type.تصميم بروشور ومطبوعات": "تصميم بروشور ومطبوعات",
  "type.تصميم واجهات UI/UX": "تصميم واجهات UI/UX",

  // ===== Convert modal =====
  "conv.title": "تحويل العملات",
  "conv.desc": "حوّل السعر إلى عملة الدولة التي ينتمي إليها العميل.",
  "conv.amountEGP": "المبلغ بالجنيه المصري",
  "conv.target": "العملة الهدف",
  "conv.run": "تحويل السعر",
  "conv.running": "جارٍ التحويل...",
  "conv.err": "تعذّر إجراء التحويل.",
  "conv.result": "السعر بالعملة المختارة",
  "conv.rate": "سعر الصرف",
  "conv.updated": "آخر تحديث",
  "conv.sectionTitle": "تحويل العملة",
  "conv.sectionDesc":
    "أدخل أي مبلغ أو استخدم «ملء تلقائي» لجلب السعر المقترح، ثم اختر عملة العميل.",
  "conv.amount": "المبلغ (جنيه مصري)",
  "conv.amountPh": "اكتب المبلغ",
  "conv.autofill": "ملء تلقائي",
  "conv.to": "التحويل إلى",
  "conv.loadingRates": "جارٍ تحديث أسعار الصرف...",
  "conv.enterAmount": "اكتب مبلغاً لعرض النتيجة.",
  "cur.EGP": "الجنيه المصري",
  "cur.SAR": "الريال السعودي",
  "cur.AED": "الدرهم الإماراتي",
  "cur.KWD": "الدينار الكويتي",
  "cur.QAR": "الريال القطري",
  "cur.OMR": "الريال العماني",
  "cur.BHD": "الدينار البحريني",
  "cur.USD": "الدولار الأمريكي",
  "cur.EUR": "اليورو",
  "cur.GBP": "الجنيه الإسترليني",

  // ===== PDF =====
  "pdf.docTitle": "تقرير تسعير",
  "pdf.h1": "تقرير تسعير المشروع",
  "pdf.projectType": "نوع المشروع",
  "pdf.experience": "الخبرة",
  "pdf.hours": "الساعات",
  "pdf.market": "السوق",
  "pdf.recommended": "السعر المقترح",
  "pdf.minLabel": "الحد الأدنى",
  "pdf.maxLabel": "الحد الأعلى",
  "pdf.analysis": "تحليل التصميم (متوسط الجودة",
  "pdf.criterion": "المعيار",
  "pdf.score": "التقييم",
  "pdf.note": "ملاحظة",
  "pdf.reason": "سبب التسعير",
  "pdf.foot": "تم توليده بواسطة منصة Vektario",
  "hiw.faq.title": "أسئلة شائعة",
  "hiw.faq.sub": "أكتر الحاجات اللي بتتسأل عن التحميل والبرومبتات، وإجاباتها.",
  "hiw.faq1.t": "التحميل مش بيبدأ، أعمل إيه؟",
  "hiw.faq1.d": "التحميل بيطلب حساب. سجّل دخول أو اعمل حساب مجاني، وبعدها زر «تحميل المورد» بينزّل ملفات المورد على جهازك.",
  "hiw.faq2.t": "محتاج حساب عشان أنزّل؟",
  "hiw.faq2.d": "أيوه، التحميل بيحتاج حساب. التصفح والبحث في المكتبة والأيقونات وعجلة الألوان والحاسبة شغالين من غير تسجيل دخول.",
  "hiw.faq3.t": "إيه الفرق بين TXT وPDF؟",
  "hiw.faq3.d": "نفس البرومبت في الصيغتين: TXT تنسخه وتلزقه جوه الأداة، وPDF هو النسخة المنسّقة اللي تقراها أو تطبعها أو ترفعها زي ما هي في أدوات توليد الصور اللي بتقبل ملفات PDF.",
  "hiw.faq4.t": "ليه كل برومبت بييجي بملفين؟",
  "hiw.faq4.d": "كل صيغة ليها استخدام: TXT للشغل جوه الأداة، وPDF نسخة منسّقة للقراءة أو الطباعة أو الرفع زي ما هو في أدوات توليد الصور اللي بتقبل ملفات PDF. وزر «تحميل المورد» بينزّل الملفين مع بعض في مرة واحدة.",
  "hiw.faq5.t": "أختار أنهي صيغة؟",
  "hiw.faq5.d": "لو هتشتغل بالبرومبت جوه أداة، خد TXT. لو عايز تقرأه أو تطبعه أو ترفعه زي ما هو في أداة بتقبل PDF، خد PDF.",
  "hiw.faq6.t": "البرومبت طلع نتيجة ضعيفة، ليه؟",
  "hiw.faq6.d": "غالبًا البرومبت بيتقصّ: من غير دور واضح، ومن غير مهمة محددة، ومن غير مراحل. برومبتات المكتبة مكتوبة بالترتيب ده: الدور، بعدين المهمة، بعدين المراحل خطوة خطوة، وفي الآخر جزء بيحدد اللي مينفعش يتغير زي نسب الصورة.",
  "hiw.faq7.t": "إزاي أستخدم البرومبت صح؟",
  "hiw.faq7.d": "افتح TXT، انسخ النص كله زي ما هو، الصقه في الأداة، وابعت الصورة اللي البرومبت بيطلبها. في برومبتات زي تحويل الصورة لمشهد إليستريشن مينفعش تكمل من غير صورة.",
  "hiw.faq8.t": "برفع صورة وبيقولي الملف كبير",
  "hiw.faq8.d": "الحد الأقصى للصورة 8 ميجابايت. اضغط الصورة أو اقصّها على الجزء المهم وجرب تاني.",
  "hiw.faq9.t": "الصورة مش ظاهرة بعد الرفع",
  "hiw.faq9.d": "اتأكد إن الملف صورة فعلًا، وإن امتداده صح (PNG أو JPG)، وإن حجمه تحت الحد.",
  "hiw.faq10.t": "الحساب بفلوس؟",
  "hiw.faq10.d": "إنشاء الحساب مجاني — بوابة التسجيل نفسها بتقول «أنشئ حسابًا مجانيًا»، ومفيش أي خطوة دفع ظهرت في رحلة التحميل.",
};

const en: Record<keyof typeof ar, string> = {
  "nav.mainAria": "Main navigation",
  "nav.privacy": "Privacy",
  "nav.terms": "Terms",
  "nav.menuAria": "Menu",
  "nav.menu": "Menu",
  "nav.home": "Home",
  "nav.howItWorks": "How it works",
  "nav.whatWeOffer": "What we offer",
  "nav.contact": "Contact us",
  "nav.about": "About",
  "nav.langAria": "Change language",
  "nav.logoAlt": "Vektario",

  "contact.title": "Contact us",
  "contact.desc": "We're always happy to hear from you.",
  "contact.email": "Email",
  "contact.telegram": "Telegram",
  "contact.support": "Support & content removal",

  "about.title": "About Vektario",
  "about.body":
    "Vektario is a smart platform for designers that brings the essential tools together in one place — helping you price projects, develop ideas, choose colors, and make creative work faster and more professional.",
  "about.disclaimerTitle": "Disclaimer",
  "about.d1": "All results and suggestions inside the platform are supporting tools only.",
  "about.d2": "Prices and recommendations may vary by project type, market, and experience level.",
  "about.d3": "The final decision — and its outcome — remains the user's responsibility.",
  "about.version": "Version 1.0 — Made with ❤️ for Designers",

  "footer.navAria": "Footer links",
  "footer.rights": "© 2026 Vektario. All rights reserved.",
  "footer.support": "Support & content removal",
  "nf.title": "Page not found",
  "nf.desc": "The link you're looking for has moved or no longer exists.",
  "nf.back": "Back to home",
  "err.title": "Something went wrong",
  "err.desc": "You can try again or go back to the home page.",
  "err.retry": "Try again",
  "err.home": "Home",

  "home.badge": "Take your design to the next level",
  "home.desc":
    "An all-in-one platform for designers, bringing smart tools and creative resources together in one place so you can deliver projects faster and more professionally.",
  "home.cta1": "Try Vektario now",
  "home.cta2": "How it works",
  "home.soon": "Coming soon",
  "home.closeAria": "Close",
  "tool.calc.title": "Project Price Calculator",
  "tool.calc.desc":
    "Estimate the right price for your project based on design type, working hours, your experience level, and project requirements.",
  "tool.calc.action": "Calculate price",
  "tool.colors.title": "Color Wheel",
  "tool.colors.action": "Discover colors",
  "tool.colors.desc":
    "Build harmonious, professional color palettes and discover the combinations that fit your design best.",
  "tool.ai.title": "Vektario AI",
  "tool.ai.desc":
    "Your smart assistant for ideas, prompts, design, branding, and creative problem solving.",
  "tool.lib.title": "Resource Library",
  "tool.lib.desc":
    "Browse PSD files, mockups, fonts, and ready-made resources that help you ship ideas faster.",
  "soon.colors.title": "Color Wheel — coming soon",
  "soon.colors.desc": "We're crafting a professional color experience for designers. Stay tuned.",
  "soon.ai.title": "Vektario AI — coming soon",
  "soon.ai.desc": "Your smart design and ideation assistant will be available shortly.",
  "soon.lib.title": "Resource Library — coming soon",
  "soon.lib.desc":
    "We're putting together a complete library of files and resources for designers.",

  // ===== Resources Library =====
  "tool.lib.action": "Browse library",
  "lib.title": "Resource Library",
  "lib.desc":
    "Ready-to-use design resources: fonts, mockups, icons, textures, templates and UI kits — all in one place.",
  "lib.searchPlaceholder": "Search a resource, category or keyword…",
  "lib.all": "All",
  "lib.featured": "Featured resources",
  "lib.allResources": "All resources",
  "lib.sort": "Sort",
  "lib.sort.best": "Best",
  "lib.sort.newest": "Newest",
  "lib.sort.assets": "File count",
  "lib.sort.az": "A–Z",
  "lib.assets": "files",
  "lib.assetsCount": "Files",
  "lib.fav": "Favorite",
  "lib.emptyTitle": "No matching results",
  "lib.emptyDesc": "Try another search term or pick a different category.",
  "lib.back": "Back to library",
  "lib.type": "Format",
  "lib.category": "Category",
  "lib.description": "Description",
  "lib.download": "Download",
  "lib.preview": "Preview",
  "lib.sort.oldest": "Oldest",
  "lib.sort.likes": "Most liked",
  "lib.sort.downloads": "Most downloaded",
  "lib.sort.saves": "Most saved",
  "lib.like": "Like",
  "lib.save": "Save",
  "lib.saved": "Saved",
  "lib.likes": "Likes",
  "lib.saves": "Saves",
  "lib.downloads": "Downloads",
  "lib.allProfessions": "All professions",
  "lib.profession": "Profession",
  "lib.teamName": "Vektario Team",
  "lib.teamRole": "Content team",
  "lib.publishedBy": "Publisher",
  "lib.addedOn": "Added on",
  "lib.fileSize": "File size",
  "lib.downloadUnavailable": "Download is not available for this resource yet",

  // ===== Vektario AI =====
  "tool.ai.action": "Chat with Vektario",
  "vai.title": "Vektario AI",
  "vai.subtitle": "Your smart assistant — I can help with anything design-related.",
  "vai.newChat": "New chat",
  "vai.history": "Chats",
  "vai.emptyTitle": "Hey, I'm Vektario 👋",
  "vai.emptyDesc": "Your smart assistant — I can help with anything design-related.",
  "vai.confirmTitle": "Start a new chat?",
  "vai.confirmDesc": "Note: the current conversation will be deleted.",
  "vai.confirmOk": "Confirm",
  "vai.confirmBack": "Back",
  "vai.placeholder": "How can I help you today?",
  "vai.send": "Send",
  "vai.upload": "Upload image",
  "vai.remove": "Remove image",
  "vai.thinking": "Vektario is thinking...",
  "vai.error": "Something went wrong while replying 😅 Try sending your message again.",
  "vai.timeout": "That reply took too long, so I stopped waiting. Try sending it again.",
  "vai.retry": "Retry",
  "vai.copy": "Copy reply",
  "vai.react": "Add a reaction",
  "vai.reacted": "Your reaction",
  "vai.reactErr": "Could not save the reaction. Try again.",
  "vai.copied": "Reply copied",
  "vai.copyPrompt": "Copy prompt",
  "vai.promptCopied": "Copied",
  "vai.imgTooLarge": "Image is too large — max 8MB.",
  "vai.imgOnly": "The uploaded file must be an image.",
  "vai.you": "You",
  "vai.noteImg": "Vektario analyzes images but never generates them.",

  "hiw.badge": "Built specifically for designers",
  "hiw.title1": "How does",
  "hiw.title2": "work?",
  "hiw.desc":
    "Everything a designer needs to deliver a project — from idea and pricing to colors and resources — in a single platform.",
  "hiw.intro.title": "From idea to final design",
  "hiw.intro.desc":
    "Vektario gathers the tools designers rely on in one place, so you spend less time jumping between websites and more time creating and delivering.",
  "hiw.steps.title": "How to use Vektario",
  "hiw.tools.title": "What does Vektario give you?",
  "hiw.tools.sub": "Six parts that work on the site today, and what each one gives you.",
  "hiw.video.title": "See Vektario in action",
  "hiw.video.sub": "A quick walkthrough of how Vektario supports every stage of your project.",
  "hiw.video.playAria": "Play video",
  "hiw.video.thumbAlt": "Vektario platform video preview",
  "hiw.why.title": "Why use Vektario?",
  "hiw.cta.title": "Ready to make Vektario part of your workflow?",
  "hiw.cta.desc": "Start using Vektario's tools and discover a new way to work as a designer.",
  "hiw.cta.btn": "Try Vektario now",
  "hiw.s1.t": "Start your project",
  "hiw.s1.d":
    "Begin with your idea and define what you want to create — a logo, a brand identity, a social post, an ad, or any creative project.",
  "hiw.s2.t": "Analyze your idea",
  "hiw.s2.d":
    "Use instant analysis to get a clearer picture of the project and its requirements, turning a rough idea into a defined direction.",
  "hiw.s3.t": "Calculate the price",
  "hiw.s3.d":
    "Use the price calculator to estimate your project's value and set a professional rate that matches the scope of work.",
  "hiw.s4.t": "Pick your colors",
  "hiw.s4.d":
    "Use the color wheel to build harmonious palettes and discover combinations that make your design look more professional.",
  "hiw.s5.t": "Talk to Vektario AI",
  "hiw.s5.d":
    "Whenever you need an idea, a suggestion, or a second opinion, talk to Vektario AI — your design-focused assistant for ideas, solutions, and guidance while you work.",
  "hiw.s6.t": "Discover resources",
  "hiw.s6.d":
    "Explore the Vektario library for files, PSDs, mockups, and ready-made resources that speed up your projects.",
  "hiw.s7.t": "Deliver your project",
  "hiw.s7.d":
    "With your ideas, colors, resources, and pricing in place, you have everything you need to deliver faster and more professionally.",
  "hiw.t1.t": "Instant analysis",
  "hiw.t1.d": "Turn your project idea into a clearer direction so you can start with confidence.",
  "hiw.t2.t": "Price calculator",
  "hiw.t2.d": "Know the right price for your project based on the actual work involved.",
  "hiw.t3.t": "Color wheel",
  "hiw.t3.d": "Explore and create harmonious color palettes for your projects.",
  "hiw.t4.t": "Vektario AI",
  "hiw.t4.d": "A smart assistant for ideas, design, prompts, and more.",
  "hiw.t5.t": "Resource library",
  "hiw.t5.d": "Files, PSDs, mockups, and ready-made resources to bring your ideas to life.",
  "hiw.w1.t": "Everything in one place",
  "hiw.w1.d":
    "Instead of hopping between dozens of sites and tools, keep your essentials inside Vektario.",
  "hiw.w2.t": "Designed for designers",
  "hiw.w2.d": "Every tool and every piece of content is built around a designer's daily needs.",
  "hiw.w3.t": "Deliver projects faster",
  "hiw.w3.d": "Cut the time lost searching and switching, and focus on executing your idea.",
  "hiw.w4.t": "Helps you create",
  "hiw.w4.d": "From pricing and colors to ideas and resources, Vektario supports every stage.",

  "calc.title1": "Project Price",
  "calc.title2": "Calculator",
  "calc.sub":
    "Fill in the details and we'll analyze your project and suggest a fair price using a fixed formula.",
  "calc.mode.before": "Before the project",
  "calc.mode.after": "After the project",
  "calc.experience": "Experience level",
  "calc.exp.junior": "Junior",
  "calc.exp.mid": "Mid-level",
  "calc.exp.senior": "Senior",
  "calc.market": "Client market",
  "calc.market.local": "Local market",
  "calc.market.gulf": "Gulf market",
  "calc.market.usa": "US market",
  "calc.market.localShort": "Local",
  "calc.market.gulfShort": "Gulf",
  "calc.market.usaShort": "US",
  "calc.projectType": "Project type",
  "calc.typeHint":
    "If you're not sure which type fits, AI will detect it automatically after analyzing your image and suggest a correction.",
  "calc.hours": "Estimated hours",
  "calc.hoursPlaceholder": "e.g. 10",
  "calc.hoursHint":
    "Enter the hours you actually spent on the design — the price depends directly on your working time.",
  "calc.beforeHoursHint":
    "Enter the hours you expect the project to take, because the price depends directly on the estimated time.",
  "calc.projectDetails": "Project details",
  "calc.projectDetailsPlaceholder":
    "Example: A professional, minimal logo for a company, with the company name integrated in a distinctive way...",
  "calc.referenceImage": "Add a reference image (optional)",
  "calc.referenceImageHint": "Add an image similar to your project idea (optional)",
  "calc.upload": "Design image or sample (required — up to 20 MB)",
  "calc.dropTitle": "Drag and drop your image here",
  "calc.dropSub": "or click to browse — 20 MB maximum",
  "calc.previewAlt": "Preview",
  "calc.removeImage": "Remove image",
  "calc.err.notImage": "Please upload a valid image file.",
  "calc.err.tooBig": "The image is over the 20 MB limit. Current size:",
  "calc.err.noImage":
    "Please upload an image or sample of the design first so we can analyze the project and give you a more accurate price.",
  "calc.err.hours": "Please enter a valid number of hours.",
  "calc.err.projectDetails": "Project details are required to calculate the price.",
  "calc.mismatch.title": "It looks like the project details don't match",
  "calc.mismatch.body": "You selected \"{selected}\", but the project details suggest you want \"{mentioned}\".",
  "calc.mismatch.selected": "Selected project type:",
  "calc.mismatch.mentioned": "Mentioned in details:",
  "calc.mismatch.editDetails": "Edit details",
  "calc.mismatch.changeType": "Change project type",
  "calc.err.generic": "Something went wrong.",
  "calc.submit": "Calculate price",
  "calc.submitting": "Calculating...",
  "calc.reset": "Reset",
  "calc.loading": "Estimating the value of your design...",
  "calc.loadingSub": "This may take a few seconds",
  "calc.detected": "Project type detected by AI",
  "calc.undetected": "Not determined",
  "calc.suggest1": "This design looks closer to",
  "calc.suggest2": "Do you want to use this type?",
  "calc.acceptSuggestion": "Yes, use the suggested type",
  "calc.keepChoice": "No, keep my choice",
  "calc.recommended": "Recommended price",
  "calc.min": "Safe minimum",
  "calc.max": "Suggested maximum",
  "calc.disclaimer":
    "Note: these prices target small and medium businesses, and can rise significantly when working with large companies or global brands.",
  "calc.currencyNote":
    "Note: the price is shown in Egyptian pounds. We recommend converting it into your client's local currency before sending the quote.",
  "calc.convertLink": "Convert the price to another currency",
  "calc.analysis": "Design analysis",
  "calc.avgQuality": "Average quality",
  "calc.reason": "Why this price",
  "calc.downloadPDF": "Download PDF",
  "calc.newCalc": "New calculation",
  "calc.faq.title1": "Frequently asked",
  "calc.faq.title2": "questions",
  "calc.faq.sub": "Everything you need to know about pricing your projects professionally.",
  "calc.q": "Q",

  "crit.جودة التصميم": "Design quality",
  "crit.التوازن البصري": "Visual balance",
  "crit.الألوان والهوية": "Color & identity",
  "crit.وضوح المحتوى": "Content clarity",

  "type.تصميم شعار وهوية بصرية": "Logo & brand identity",
  "type.تصاميم سوشيال ميديا": "Social media designs",
  "type.تصميم بروشور ومطبوعات": "Brochure & print design",
  "type.تصميم واجهات UI/UX": "UX/UI design",

  "conv.title": "Currency converter",
  "conv.desc": "Convert the price into your client's local currency.",
  "conv.amountEGP": "Amount in Egyptian pounds",
  "conv.target": "Target currency",
  "conv.run": "Convert price",
  "conv.running": "Converting...",
  "conv.err": "Conversion failed.",
  "conv.result": "Price in selected currency",
  "conv.rate": "Exchange rate",
  "conv.updated": "Last updated",
  "conv.sectionTitle": "Currency conversion",
  "conv.sectionDesc":
    'Type any amount or hit "Autofill" to use the recommended price, then pick your client\'s currency.',
  "conv.amount": "Amount (Egyptian pounds)",
  "conv.amountPh": "Enter an amount",
  "conv.autofill": "Autofill",
  "conv.to": "Convert to",
  "conv.loadingRates": "Updating exchange rates...",
  "conv.enterAmount": "Enter an amount to see the result.",
  "cur.EGP": "Egyptian Pound",
  "cur.SAR": "Saudi Riyal",
  "cur.AED": "UAE Dirham",
  "cur.KWD": "Kuwaiti Dinar",
  "cur.QAR": "Qatari Riyal",
  "cur.OMR": "Omani Rial",
  "cur.BHD": "Bahraini Dinar",
  "cur.USD": "US Dollar",
  "cur.EUR": "Euro",
  "cur.GBP": "British Pound",

  "pdf.docTitle": "Pricing report",
  "pdf.h1": "Project pricing report",
  "pdf.projectType": "Project type",
  "pdf.experience": "Experience",
  "pdf.hours": "Hours",
  "pdf.market": "Market",
  "pdf.recommended": "Recommended price",
  "pdf.minLabel": "Minimum",
  "pdf.maxLabel": "Maximum",
  "pdf.analysis": "Design analysis (average quality",
  "pdf.criterion": "Criterion",
  "pdf.score": "Score",
  "pdf.note": "Note",
  "pdf.reason": "Why this price",
  "pdf.foot": "Generated by the Vektario platform",
  "hiw.faq.title": "Frequently asked questions",
  "hiw.faq.sub": "The things people ask most about downloads and prompts, answered.",
  "hiw.faq1.t": "My download does not start. What now?",
  "hiw.faq1.d": "Downloads ask for an account. Sign in or create a free account, then the Download resource button saves the resource files to your device.",
  "hiw.faq2.t": "Do I need an account to download?",
  "hiw.faq2.d": "Yes, downloads need an account. Browsing and searching the library, the icons, the colour wheel and the calculator all work without signing in.",
  "hiw.faq3.t": "What is the difference between the TXT and the PDF?",
  "hiw.faq3.d": "The same prompt in two formats: the TXT is for copying and pasting into a tool, and the PDF is the designed version you read, print, or upload as it is into image generation tools that accept PDF files.",
  "hiw.faq4.t": "Why does every prompt come as two files?",
  "hiw.faq4.d": "Each format has a job: the TXT for working inside a tool, and the PDF as the designed version to read, print, or upload as it is into image generation tools that accept PDF files. The Download resource button saves both files together in one go.",
  "hiw.faq5.t": "Which format should I pick?",
  "hiw.faq5.d": "If you are going to work with the prompt inside a tool, take the TXT. If you want to read it, print it, or upload it as it is into a tool that accepts PDF, take the PDF.",
  "hiw.faq6.t": "The prompt gave me a weak result. Why?",
  "hiw.faq6.d": "Usually the prompt was trimmed: no clear role, no specific mission, no phases. Library prompts are written in that order: the role, then the mission, then the phases one by one, and at the end the part that fixes what must not change, such as the image proportions.",
  "hiw.faq7.t": "How do I use a prompt properly?",
  "hiw.faq7.d": "Open the TXT, copy the whole text as it is, paste it into the tool, and send the image the prompt asks for. Prompts like the photo-to-flat-illustration one cannot run without an image.",
  "hiw.faq8.t": "I upload an image and it says the file is too large",
  "hiw.faq8.d": "Images are capped at 8 MB. Compress the image or crop it to the part that matters and try again.",
  "hiw.faq9.t": "The image does not show after uploading",
  "hiw.faq9.d": "Check the file really is an image, that its extension is right (PNG or JPG), and that it is under the size limit.",
  "hiw.faq10.t": "Does the account cost anything?",
  "hiw.faq10.d": "Creating an account is free, as the sign-up gate itself says, and no payment step appeared anywhere in the download flow.",
};

export type TKey = keyof typeof ar;

/** A translator bound to one language, for a surface that must not follow the
 *  site toggle (the Vektario AI chat is Arabic always). */
export function tFor(lang: Lang) {
  return (key: TKey): string => DICT[lang][key] ?? DICT.ar[key] ?? key;
}

const DICT: Record<Lang, Record<TKey, string>> = { ar, en };

type Ctx = {
  lang: Lang;
  dir: "rtl" | "ltr";
  t: (key: TKey) => string;
  toggleLang: () => void;
  locale: string;
};

const I18nContext = createContext<Ctx | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>("ar");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === "en" || saved === "ar") setLang(saved);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    const dir = lang === "ar" ? "rtl" : "ltr";
    document.documentElement.setAttribute("lang", lang);
    document.documentElement.setAttribute("dir", dir);
  }, [lang]);

  const toggleLang = useCallback(() => {
    setLang((prev) => {
      const next: Lang = prev === "ar" ? "en" : "ar";
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      lang,
      dir: lang === "ar" ? "rtl" : "ltr",
      locale: lang === "ar" ? "ar-EG" : "en-US",
      t: (key: TKey) => DICT[lang][key] ?? DICT.ar[key] ?? key,
      toggleLang,
    }),
    [lang, toggleLang],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): Ctx {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    return {
      lang: "ar",
      dir: "rtl",
      locale: "ar-EG",
      t: (key: TKey) => DICT.ar[key] ?? key,
      toggleLang: () => {},
    };
  }
  return ctx;
}
