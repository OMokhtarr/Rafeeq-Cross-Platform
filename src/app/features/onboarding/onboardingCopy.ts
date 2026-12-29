/**
 * Every onboarding string, Arabic and English. Kept apart from strings.ts so
 * the tour copy can be read and edited as one piece; onboardingCopy.test.ts
 * checks it covers the catalog exactly.
 */
import type { Lang } from "../../core/i18n/strings";
import { toHindiNumbers } from "../../core/utils/arabic.util";
import type { TourId, WelcomeSlideId } from "./tourCatalog";

export interface StepCopy {
  title: string;
  body: string;
}

export interface OnboardingCopy {
  controls: {
    next: string;
    prev: string;
    skip: string;
    done: string;
    getStarted: string;
    showMe: string;
    whatsNew: string;
    /** The What's new heading once the installed versionName is known. */
    whatsNewIn: (version: string) => string;
    chooseLanguage: string;
    arabic: string;
    english: string;
    dialogLabel: string;
    stepOf: (n: number, total: number) => string;
  };
  slides: Record<WelcomeSlideId, StepCopy>;
  tours: Record<TourId, Record<string, StepCopy>>;
  /** Keyed by the feature's key. */
  releases: Record<string, StepCopy>;
  settings: {
    section: string;
    welcome: string;
    welcomeDesc: string;
    tips: string;
    tipsDesc: string;
    tipsDone: string;
    whatsNew: string;
    whatsNewDesc: string;
    show: string;
    replay: string;
  };
}

const ar: OnboardingCopy = {
  controls: {
    next: "التالي",
    prev: "السابق",
    skip: "تخطي",
    done: "تم",
    getStarted: "ابدأ الآن",
    showMe: "أرني",
    whatsNew: "ما الجديد",
    whatsNewIn: (version) => `الجديد في الإصدار ${toHindiNumbers(version).replace(/\./g, "٫")}`,
    chooseLanguage: "اختر اللغة",
    arabic: "العربية",
    english: "English",
    dialogLabel: "جولة تعريفية",
    stepOf: (n, total) => `الخطوة ${n} من ${total}`,
  },
  slides: {
    welcome: { title: "أهلًا بك في رفيق", body: "بسم الله الرحمن الرحيم — رفيقك اليومي مع القرآن والأذكار والصلاة." },
    read: { title: "اقرأ واستمع", body: "مصحف بألوان التجويد، وتفاسير، ونخبة من القرّاء — ويعمل دون اتصال." },
    recite: { title: "سمّع واحفظ", body: "سمّع من حفظك فتظهر الآيات كلمة بكلمة، وأخفِ الآيات لتراجع، وسِر على خطة حفظ." },
    quiz: { title: "اختبر حفظك", body: "ثلاثة اختبارات: أكمل الآية، والمتشابهات، وأكمل النهايات." },
    worship: { title: "عبادتك اليومية", body: "أذكار الصباح والمساء وغيرها مع عدّاد، ومتابع لعباداتك يومًا بيوم." },
    prayer: { title: "الصلاة والقبلة", body: "مواقيت الصلاة حسب موقعك، وبوصلة القبلة، وأدوات للشاشة الرئيسية." },
    prayerNoWidget: { title: "الصلاة والقبلة", body: "مواقيت الصلاة حسب موقعك، وبوصلة القبلة، وتذكير بالصلاة والأذكار وصيام السنة." },
  },
  tours: {
    home: {
      tabs: { title: "التنقل", body: "كل أقسام التطبيق في الشريط السفلي: الرئيسية والمصحف والاختبارات والأذكار والحفظ." },
      more: { title: "المزيد", body: "مواقيت الصلاة والقبلة، ومتابع العبادات، ومشاعري، والحساب، والإعدادات." },
    },
    viewer: {
      swipe: { title: "قلّب الصفحات", body: "اسحب يمينًا أو يسارًا للانتقال بين الصفحات." },
      pill: { title: "السور والأجزاء", body: "اضغط هنا للانتقال إلى أي سورة أو جزء أو حزب." },
      play: { title: "استمع أو سمّع", body: "اضغط للاستماع إلى التلاوة، واضغط مطوّلًا للتبديل إلى وضع التسميع." },
      hide: { title: "أخفِ للمراجعة", body: "أخفِ الآيات لتختبر حفظك، ثم اكشفها كلمة كلمة." },
      verse: { title: "خيارات الآية", body: "اضغط مطوّلًا على أي كلمة، أو على رقم الآية، للتفسير والملاحظات والعلامات." },
      nav: { title: "العلامات والبحث", body: "افتح آياتك المحفوظة، أو ابحث في نص القرآن." },
      immersive: { title: "قراءة بلا مشتّتات", body: "انقر مرتين لإخفاء الأشرطة والتركيز على الصفحة، وانقر مرتين مجددًا لإظهارها." },
    },
    "viewer.verseSheet": {
      actions: { title: "استمع ودوّن واحفظ", body: "شغّل الآية، أو أضف ملاحظة، أو ضع عليها علامة." },
      tafsir: { title: "التفسير", body: "اختر التفسير، أو نزّل تفسيرًا جديدًا من المكتبة." },
      swipe: { title: "الآية التالية", body: "اسحب على الآية للانتقال إلى الآية التالية أو السابقة." },
    },
    "viewer.playbackSheet": {
      range: { title: "حدّد المقطع", body: "اختر آية البداية وآية النهاية." },
      quick: { title: "اختيار سريع", body: "هذه الصفحة أو السورة أو الجزء أو القرآن كاملًا بنقرة واحدة." },
      reciter: { title: "القارئ", body: "اختر القارئ، ونزّل السور للاستماع دون اتصال." },
      speed: { title: "السرعة والتكرار", body: "غيّر سرعة التلاوة، وكرّر كل آية أو المقطع كله لتحفظ." },
    },
    "viewer.playbackBar": {
      controls: { title: "التحكم في التلاوة", body: "الآية السابقة والتالية، والإيقاف المؤقت، والإيقاف، وإعدادات التشغيل." },
    },
    "viewer.reciteBar": {
      transcript: { title: "ما تقرؤه", body: "يظهر هنا ما يسمعه رفيق، وتنكشف الآيات كلما قرأتها صحيحة." },
      counters: { title: "الأخطاء والتجويد", body: "الأحمر للكلمات الخاطئة أو الناقصة، والبرتقالي للحركات والتجويد. اضغط الزر الأخضر لسماع الآية من القارئ." },
      stop: { title: "إنهاء التسميع", body: "اضغط لإيقاف الاستماع." },
    },
    "viewer.reciteReveal": {
      reveal: { title: "توقفت؟", body: "اكشف الكلمة التالية أو الآية التالية." },
    },
    "viewer.savedRecitations": {
      button: { title: "التسميعات المحفوظة", body: "هنا تجد التسميعات التي حفظتها، لتستمع إليها وتراجع أخطاءها." },
    },
    "viewer.review": {
      hearMe: { title: "استمع لتلاوتك", body: "اسمع الآية بصوتك، ثم من القارئ، لتعرف موضع الخطأ." },
      save: { title: "احفظه إن شئت", body: "يُحفظ على هاتفك فقط، حتى ١٠ تسميعات. وإن لم تحفظه فسيُحذف." },
    },
    "viewer.reveal": {
      word: { title: "اكشف كلمة", body: "يُظهر الكلمة التالية من الآيات المخفية." },
      verse: { title: "اكشف آية", body: "يُظهر الآية التالية كاملة." },
    },
    "viewer.listen": {
      play: { title: "التكرار والمهلة", body: "اضغط زر التشغيل لتكرار الآية أو النطاق حتى ٢٠ مرة، ولإضافة مهلة بين الآيات." },
    },
    "viewer.recite": {
      play: { title: "سمّع من حفظك", body: "اضغط مطوّلًا على هذا الزر للتبديل إلى وضع التسميع. مجاني ويعمل دون اتصال." },
    },
    "viewer.listenSheet": {
      gap: { title: "مهلة بين الآيات", body: "توقّف قصير بعد كل آية لتردّد خلف القارئ." },
      downloads: { title: "إدارة التحميلات", body: "اعرض التلاوات المحفوظة، واحذف سورة أو امسح الكل." },
    },
    "viewer.landscape": {
      page: { title: "القراءة بالوضع الأفقي", body: "أدر هاتفك لتكبير خط القرآن، ثم مرّر لأسفل الصفحة." },
    },
    "viewer.similar": {
      verse: { title: "الآيات المتشابهة", body: "اضغط مطوّلًا على آية، ثم اختر الآيات المتشابهة من أعلى نافذتها." },
    },
    "viewer.surahName": {
      pill: { title: "اسم السورة", body: "يظهر الآن بخط المصحف. اضغط عليه للانتقال إلى أي سورة أو جزء أو حزب." },
    },
    "viewer.similarSheet": {
      button: { title: "الآيات المتشابهة", body: "الآيات التي تشترك مع هذه الآية في ثلاث كلمات متتالية أو أكثر، والكلمات المشتركة بالذهبي." },
    },
    surahJuz: {
      tabs: { title: "تصفّح كما تحب", body: "حسب السورة، أو الجزء، أو الحزب وأرباعه." },
    },
    search: {
      input: { title: "ابحث في القرآن", body: "اكتب كلمات من الآية لتجدها في المصحف." },
      recents: { title: "عمليات البحث الأخيرة", body: "اضغط على أي بحث سابق لتعيده." },
    },
    "search.voice": {
      mic: { title: "ابحث بالتلاوة", body: "اضغط الميكروفون واتلُ أي جزء من آية ليجدها رفيق. يعمل دون اتصال." },
    },
    quizList: {
      ayah: { title: "أكمل الآية", body: "تُعرض عليك بداية آية، فتكملها من حفظك." },
      mutashabihat: { title: "المتشابهات", body: "ميّز بين الآيات المتشابهة وأكمل الصحيحة منها." },
      nehayat: { title: "أكمل النهايات", body: "اختر النهاية الصحيحة للآية بعد علامة الوقف." },
    },
    quizSetup: {
      mode: { title: "بسيط أو متقدّم", body: "الوضع المتقدّم يتيح لك الجمع بين عدة نطاقات." },
      scope: { title: "النطاق", body: "اختبر نفسك في سور أو صفحات أو أجزاء." },
      count: { title: "عدد الأسئلة", body: "اختر عدد أسئلة الاختبار." },
      start: { title: "ابدأ", body: "ابدأ الاختبار متى كنت مستعدًا." },
    },
    "quizSetup.crossSurah": {
      tab: { title: "بين السور فقط", body: "في «متقدم» اختر نطاقات من سورتين أو أكثر، ثم فعّل «بين السور فقط» لتُسأل عن المتشابهات بين السور." },
    },
    azkar: {
      mine: { title: "أذكاري", body: "الأذكار التي تميّزها بنجمة تجتمع هنا." },
      progress: { title: "تقدّمك", body: "يظهر على كل قسم مقدار ما أتممته." },
    },
    "azkar.passages": {
      morning: { title: "آيات الأذكار كاملة", body: "آية الكرسي والمعوّذات وخواتيم البقرة تظهر الآن كاملة في أذكارها." },
    },
    azkarCategory: {
      counter: { title: "العدّاد", body: "اضغط مع كل تكرار حتى يكتمل العدد." },
      star: { title: "أضف إلى أذكاري", body: "ميّز الذكر بنجمة ليظهر في أذكاري." },
      swipe: { title: "ابدأ من جديد", body: "اسحب البطاقة جانبًا لتصفير عدّادها." },
      ref: { title: "المصدر", body: "اعرض مصدر هذا الذكر." },
    },
    hifzSetup: {
      add: { title: "محفوظك", body: "أضف السور أو الأجزاء أو الصفحات التي تحفظها." },
      goal: { title: "مقدار كل جلسة", body: "حدّد مقدار ما تراجعه في كل جلسة." },
      generate: { title: "أنشئ خطتك", body: "يقسّم رفيق محفوظك إلى جلسات مراجعة." },
    },
    hifzDashboard: {
      hero: { title: "اسحب للمزيد", body: "اسحب البطاقة لترى إحصاءاتك وأفضل خططك." },
      streak: { title: "أيامك المتتالية", body: "اضغط لترى سلسلة أيامك." },
      sessions: { title: "كل الجلسات", body: "اعرض جلسات خطتك وعلّم ما أنجزته." },
    },
    "hifzDashboard.today": {
      chip: { title: "جلسات اليوم", body: "اضغط لترى ما أنجزته اليوم، وافتح أي جلسة في المصحف أو اختبر نفسك فيها." },
    },
    "hifzDashboard.streakCare": {
      streak: { title: "تذكير سلسلة المواظبة", body: "اضغط على سلسلتك لتختار وقت تذكير يومي بالحفظ." },
      restore: { title: "استعد سلسلتك", body: "استعد سلسلة طويلة فقدتها، بجلسات في أيام متتالية." },
    },
    hifzSessions: {
      done: { title: "أنجزتها", body: "علّم الجلسة عند الانتهاء منها." },
      open: { title: "راجع واختبر", body: "افتح الجلسة في المصحف، أو اختبر نفسك فيها بعد إنجازها." },
    },
    more: {
      cards: { title: "المزيد من رفيق", body: "مواقيت الصلاة والقبلة، ومتابع العبادات، ومشاعري، والحساب، والإعدادات." },
    },
    feelings: {
      grid: { title: "كيف تشعر الآن؟", body: "اختر ما تشعر به لتقرأ آيات وأدعية تناسبه." },
    },
    "feelings.new": {
      lonely: { title: "الوحدة", body: "جديد: آيات وأدعية حين تشعر بالوحدة." },
      guilty: { title: "الذنب والندم", body: "جديد: آيات وأدعية حين تندم على ذنب، ترجو بها مغفرة الله." },
    },
    "feelings.detail": {
      verse: { title: "آيات لك", body: "اضغط على الآية لتفتحها في المصحف." },
      duas: { title: "أدعية", body: "أدعية تقولها في هذا الحال، مع مصدر كل دعاء." },
    },
    "prayerTimes.setup": {
      grant: { title: "موقعك", body: "اسمح بالوصول إلى موقعك لحساب مواقيت الصلاة واتجاه القبلة." },
    },
    prayerTimes: {
      next: { title: "الصلاة القادمة", body: "الوقت المتبقي حتى الصلاة القادمة." },
      compass: { title: "شغّل البوصلة", body: "اضغط هنا واسمح بالوصول حين يسألك الآيفون، ليشير المؤشر إلى الكعبة." },
      qibla: { title: "القبلة", body: "أدر هاتفك حتى يشير المؤشر إلى الكعبة." },
      options: { title: "الخيارات", body: "طريقة الحساب والمذهب، والمواقيت المعروضة." },
    },
    "prayerTimes.alarms": {
      menu: { title: "منبّهات الصلاة", body: "من هنا تضبط منبّهًا قبل أي صلاة أو بعدها، يرنّ كل يوم حتى والتطبيق مغلق." },
    },
    "prayerTimes.calendar": {
      button: { title: "التقويم الهجري", body: "الشهر الهجري مع التاريخ الميلادي، والمناسبات القادمة وعدّ تنازلي لأقربها." },
    },
    tracker: {
      item: { title: "سجّل عبادتك", body: "اضغط على العبادة بعد أدائها." },
      locked: { title: "لم يحن وقتها", body: "تُفتح كل عبادة عند دخول وقتها." },
      shortcut: { title: "اختصار", body: "اضغط مطوّلًا على الأذكار أو ورد القرآن لتفتحها مباشرة." },
      strip: { title: "الأيام السابقة", body: "اختر يومًا من الأسبوع أو من التقويم لتراجعه أو تعدّله." },
      header: { title: "الإعدادات والمساعدة", body: "اختر ما تتابعه ووزن كل قسم، واقرأ كيف تُحسب النتيجة." },
    },
    bookmarks: {
      tabs: { title: "علاماتك", body: "الصفحات والآيات المحفوظة، وجلسات الاستماع التي يمكنك استئنافها." },
    },
    "bookmarks.pages": {
      save: { title: "احفظ الصفحة", body: "احفظ الصفحة المفتوحة في المصحف، وتجدها في تبويب الصفحات." },
    },
    settings: {
      look: { title: "اللغة والمظهر", body: "بدّل بين العربية والإنجليزية، وبين الوضع الليلي والنهاري." },
      sync: { title: "المحتوى دون اتصال", body: "يُبقي رفيق المحتوى محدّثًا، ويمكنك المزامنة الآن." },
      reminders: { title: "تذكير الصلاة", body: "تنبيه عند دخول وقت كل صلاة." },
      remindersIos: {
        title: "تذكير الصلاة",
        body: "تنبيه عند دخول وقت كل صلاة. افتح رفيق مرة في الأسبوع على الأقل ليستمر وصول التذكيرات.",
      },
      tours: { title: "الجولات والنصائح", body: "أعد مشاهدة شرائح الترحيب ونصائح الصفحات من هنا." },
    },
    "settings.mushaf": {
      select: { title: "نوع المصحف", body: "اختر مصحف المدينة ١٤٠٥ أو ١٤٢١ بعد أن ترى صفحة من كلٍّ منهما، وكلاهما بألوان التجويد نفسها." },
    },
    "settings.fasting": {
      switch: { title: "تذكير صيام السنة", body: "تنبيه في الليلة السابقة لأيام صيام السنة، كالاثنين والخميس والأيام البيض." },
    },
    "settings.widgets": {
      section: {
        title: "أدوات الشاشة الرئيسية",
        body: "ضع آية اليوم أو سلسلة المواظبة أو متابعة العبادات أو الأذكار على شاشتك الرئيسية.",
      },
    },
    widgets: {
      list: { title: "خصّص أدواتك", body: "أضف أداة إلى شاشتك الرئيسية، ثم اضغط الترس بجانبها لتغيير شكلها." },
    },
    mushafType: {
      cards: { title: "نوع المصحف", body: "اسحب لترى الصفحة نفسها في كل مصحف، ثم اضغط على المصحف الذي تقرأ منه." },
    },
    tafsirLibrary: {
      library: { title: "مكتبة التفاسير", body: "نزّل تفسيرًا لتقرأه دون اتصال." },
      downloaded: { title: "تفاسيرك", body: "التفاسير المنزّلة، احذفها أو أعد تنزيلها من هنا." },
    },
    account: {
      notes: { title: "ملاحظاتك", body: "كل ملاحظاتك على الآيات في مكان واحد." },
      backup: { title: "النسخ الاحتياطي", body: "صدّر بياناتك واستعدها على جهاز آخر." },
      streak: { title: "احمِ سلسلتك", body: "استخدم التجميد لتحافظ على سلسلتك في يوم يفوتك." },
    },
    "account.sync": {
      identity: {
        title: "حسابك",
        body: "من هنا تسجّل الدخول أو الخروج، وبعد تسجيل الدخول ترى هنا متى تزامنت بياناتك آخر مرة.",
      },
    },
  },
  releases: {
    prayerAlarms: {
      title: "منبّهات الصلاة",
      body: "اضبط منبّهات ترنّ قبل الصلاة أو بعدها، كالسحور قبل الفجر، وتتبع المواقيت كل يوم. يمكن تخصيصها لأيام معيّنة أو لرمضان فقط.",
    },
    feelings: {
      title: "مشاعري",
      body: "اختر ما تشعر به، واقرأ له آيات وأدعية.",
    },
    accountSync: {
      title: "الحساب والمزامنة",
      body: "سجّل الدخول لتتزامن ملاحظاتك وحفظك ومتابعة العبادات وإعداداتك بين أجهزتك.",
    },
    hijriCalendar: {
      title: "التقويم الهجري",
      body: "في صفحة مواقيت الصلاة: الشهر الهجري مع التاريخ الميلادي، والمناسبات القادمة وعدّ تنازلي لأقربها.",
    },
    playbackRepeat: {
      title: "التكرار والمهلة بين الآيات",
      body: "كرّر الآية أو النطاق حتى ٢٠ مرة، وأضف مهلة بين الآيات لتردّد خلف القارئ. يُحفظ نطاقك المخصص كاختيار سريع، وتدير تحميلاتك من الإعدادات نفسها.",
    },
    landscapeReading: {
      title: "القراءة بالوضع الأفقي",
      body: "أدر هاتفك في المصحف لتكبير خط القرآن. وخط ذهبي على حافة كل صفحة يبيّن إن كانت يمنى أو يسرى كما في المصحف المطبوع.",
    },
    similarVerses: {
      title: "الآيات المتشابهة",
      body: "اضغط مطوّلًا على آية لترى الآيات التي تشبهها، مع إبراز الكلمات المشتركة. يعمل دون اتصال.",
    },
    mushaf1405: {
      title: "مصحف المدينة ١٤٠٥",
      body: "جديد: مصحف المدينة ١٤٠٥ بألوان التجويد نفسها. اختره من الإعدادات.",
    },
    hifzStreakCare: {
      title: "سلسلة المواظبة",
      body: "اختر وقت تذكير يومي بالحفظ، واستعد سلسلة طويلة فقدتها. ويمكنك الآن تعديل نطاقات الصفحات في محفوظك.",
    },
    fastingReminders: {
      title: "تذكير صيام السنة",
      body: "تنبيه في الليلة السابقة للاثنين والخميس والأيام البيض وعرفة وعاشوراء وغيرها. فعّله من الإعدادات.",
    },
    quizCrossSurah: {
      title: "المتشابهات بين السور",
      body: "في اختبار المتشابهات، اختر «بين السور فقط» لتُسأل عن المتشابهات بين سورتين أو أكثر. ويبقى الاختبار الجاري محفوظًا حين تنتقل بين الصفحات.",
    },
    mushafType: {
      title: "اختر مصحفك بالصور",
      body: "صفحة جديدة لنوع المصحف في الإعدادات: شاهد صفحة من مصحف المدينة ١٤٠٥ ومن ١٤٢١ جنبًا إلى جنب، ثم اختر ما تقرأ منه.",
    },
    homeWidgets: {
      title: "أدوات جديدة للشاشة الرئيسية",
      body: "آية اليوم، وسلسلة المواظبة، ومتابعة العبادات، وأذكار الصباح والمساء. أضفها من الإعدادات ← أدوات الشاشة الرئيسية، واضغط مطوّلًا على أيقونة رفيق للاختصارات.",
    },
    feelingsLonelyGuilty: {
      title: "مشاعر جديدة",
      body: "في مشاعري الآن: «الوحدة» و«الذنب والندم»، مع آيات وأدعية لكلٍّ منهما.",
    },
    azkarFullPassages: {
      title: "آيات الأذكار كاملة",
      body: "آية الكرسي والإخلاص والمعوّذتان وخواتيم البقرة وغيرها تظهر الآن كاملة في الأذكار، لا أوائلها فقط.",
    },
    freeRecite: {
      title: "وضع التسميع مجاني",
      body: "لم يعد يحتاج إلى اشتراك. يتعرّف رفيق على تلاوتك داخل هاتفك، فلا يغادره صوتك، ويعمل دون اتصال.",
    },
    freeSync: {
      title: "المزامنة مجانية",
      body: "سجّل الدخول واختر المزامنة، لتنتقل ملاحظاتك وحفظك ومتابعة العبادات وإعداداتك إلى أجهزتك الأخرى.",
    },
    voiceSearch: {
      title: "ابحث بتلاوتك",
      body: "اتلُ أي جزء من آية في البحث ليجدها رفيق. يجري ذلك داخل هاتفك ودون اتصال.",
    },
    savedPages: {
      title: "احفظ صفحات المصحف",
      body: "احفظ الصفحة التي توقفت عندها من المحفوظات، وارجع إليها من تبويب الصفحات الجديد.",
    },
    widgetLooks: {
      title: "أدوات بالشكل الذي تحب",
      body: "صفحة واحدة في الإعدادات لكل أدوات الشاشة الرئيسية. اضغط الترس لتغيير الخلفية والشفافية والألوان وحجم النص.",
    },
    surahCalligraphy: {
      title: "أسماء السور بخط المصحف",
      body: "يظهر اسم السورة أعلى المصحف بالخط نفسه الذي في صفحاته. وأصبحت الصفحات أرتب في شاشتك، ويختفي الشريط السفلي أثناء الكتابة.",
    },
    tajweedNotes: {
      title: "ملاحظات التجويد أثناء التسميع",
      body: "خط برتقالي تحت الكلمة ينبّهك إلى مدّ أو غنّة أو قلقلة ناقصة، ومراجعة بعد التوقف. هي تنبيهات قد يفوتها بعض الأخطاء.",
    },
    seekAnywhere: {
      title: "انتقل إلى أي موضع في السورة",
      body: "حرّك شريط التلاوة في السيارة أو في بطاقة التشغيل على هاتفك، لتتابع من الموضع الذي اخترته ولو كان في وسط الآية.",
    },
    reciteKeepsUp: {
      title: "التسميع يتابعك دون توقف",
      body: "سمّع دون أن تقف بين الآيات، ويتابعك رفيق بثبات أكبر. ولم يعد التسميع يُغلق سريعًا إذا توقفت لتتذكّر.",
    },
    reciteRecordings: {
      title: "استمع لتسميعك",
      body: "يُسجَّل تسميعك على هاتفك لتعيد سماعه، وترى أخطاءه وملاحظات تجويده على المصحف. ويمكنك حفظ ١٠ تسميعات.",
    },
    recitePauses: {
      title: "اخرج وعُد إلى تسميعك",
      body: "إذا جاءتك مكالمة أو خرجت من التطبيق توقف التسميع مؤقتًا، ثم يكمل من موضعك حين تعود خلال ١٠ دقائق.",
    },
  },
  settings: {
    section: "الجولات والنصائح",
    welcome: "شرائح الترحيب",
    welcomeDesc: "شاهد التعريف بالتطبيق من جديد",
    tips: "نصائح الصفحات",
    tipsDesc: "أعد عرض النصائح عند زيارة كل صفحة",
    tipsDone: "ستظهر النصائح مجددًا عند زيارة كل صفحة.",
    whatsNew: "ما الجديد",
    whatsNewDesc: "آخر الميزات المضافة",
    show: "عرض",
    replay: "إعادة",
  },
};

const en: OnboardingCopy = {
  controls: {
    next: "Next",
    prev: "Previous",
    skip: "Skip",
    done: "Done",
    getStarted: "Get started",
    showMe: "Show me",
    whatsNew: "What's new",
    whatsNewIn: (version) => `What's new in ${version}`,
    chooseLanguage: "Choose your language",
    arabic: "العربية",
    english: "English",
    dialogLabel: "Guided tour",
    stepOf: (n, total) => `Step ${n} of ${total}`,
  },
  slides: {
    welcome: { title: "Welcome to Rafeeq", body: "In the name of Allah — your daily companion for the Quran, azkar and prayer." },
    read: { title: "Read & listen", body: "A Tajweed-coloured mushaf, tafsir and a choice of reciters — all working offline." },
    recite: { title: "Recite & memorize", body: "Recite from memory and the verses appear word by word. Hide verses to revise, and follow a Hifz plan." },
    quiz: { title: "Test yourself", body: "Three quizzes: Complete the Verse, Similar Verses and Verse Endings." },
    worship: { title: "Daily worship", body: "Morning, evening and other azkar with a counter, plus a tracker for your daily worship." },
    prayer: { title: "Prayer & Qibla", body: "Prayer times for your location, a Qibla compass and widgets for your home screen." },
    prayerNoWidget: { title: "Prayer & Qibla", body: "Prayer times for your location, a Qibla compass, and reminders for prayer, azkar and Sunnah fasting." },
  },
  tours: {
    home: {
      tabs: { title: "Getting around", body: "Every section is one tap away in the bar below: Home, Quran, Quiz, Azkar and Hifz." },
      more: { title: "More", body: "Prayer times & Qibla, the Worship Tracker, Feelings, your account and settings." },
    },
    viewer: {
      swipe: { title: "Turn pages", body: "Swipe left or right to move between pages." },
      pill: { title: "Surahs & juz", body: "Tap to jump to any surah, juz or hizb." },
      play: { title: "Listen or recite", body: "Tap to listen. Long-press to switch to recite mode." },
      hide: { title: "Hide to revise", body: "Hide the verses to test your memory, then reveal them word by word." },
      verse: { title: "Verse options", body: "Long-press any word, or tap a verse number, for tafsir, notes and bookmarks." },
      nav: { title: "Bookmarks & search", body: "Save this page, open your bookmarks, or search the Quran text." },
      immersive: { title: "Distraction-free", body: "Double-tap to hide the bars and focus on the page. Double-tap again to bring them back." },
    },
    "viewer.verseSheet": {
      actions: { title: "Play, note, bookmark", body: "Play this verse, add a note, or bookmark it." },
      tafsir: { title: "Tafsir", body: "Pick a tafsir, or download one from the library." },
      swipe: { title: "Next verse", body: "Swipe the verse to move to the next or previous one." },
    },
    "viewer.playbackSheet": {
      range: { title: "Choose a range", body: "Pick the first and last verse." },
      quick: { title: "Quick select", body: "This page, surah, juz or the whole Quran in one tap." },
      reciter: { title: "Reciter", body: "Choose a reciter and download surahs to listen offline." },
      speed: { title: "Speed & repeat", body: "Change the speed, and repeat each verse or the whole range to memorize." },
    },
    "viewer.playbackBar": {
      controls: { title: "Playback controls", body: "Previous and next verse, pause, stop, and playback settings." },
    },
    "viewer.reciteBar": {
      transcript: { title: "What you recite", body: "What Rafeeq hears shows here, and verses appear as you recite them correctly." },
      counters: { title: "Mistakes and tajweed", body: "Red is for wrong or missed words, orange for harakat and tajweed. The green button plays the ayah by the reciter." },
      stop: { title: "Stop reciting", body: "Tap to stop listening." },
    },
    "viewer.reciteReveal": {
      reveal: { title: "Stuck?", body: "Reveal the next word or the next verse." },
    },
    "viewer.savedRecitations": {
      button: { title: "Saved recitations", body: "The recitations you save are here, to hear again and go over their slips." },
    },
    "viewer.review": {
      hearMe: { title: "Hear yourself", body: "Play the ayah in your own voice, then by the reciter, to find the slip." },
      save: { title: "Save it if you like", body: "It stays on your phone only, up to 10 recitations. If you don't save it, it is deleted." },
    },
    "viewer.reveal": {
      word: { title: "Reveal a word", body: "Shows the next hidden word." },
      verse: { title: "Reveal a verse", body: "Shows the whole next verse." },
    },
    "viewer.listen": {
      play: { title: "Repeat and pause", body: "Tap play to repeat a verse or the range up to 20 times, and to add a pause between verses." },
    },
    "viewer.recite": {
      play: { title: "Recite from memory", body: "Long-press this button to switch to recite mode. It's free and works offline." },
    },
    "viewer.listenSheet": {
      gap: { title: "Pause between verses", body: "A short pause after each verse, so you can repeat after the reciter." },
      downloads: { title: "Manage downloads", body: "See your saved audio, delete one surah, or clear all." },
    },
    "viewer.landscape": {
      page: { title: "Read in landscape", body: "Turn your phone sideways for larger Quran text, then scroll down the page." },
    },
    "viewer.similar": {
      verse: { title: "Similar verses", body: "Long-press a verse, then tap Similar verses at the top of its sheet." },
    },
    "viewer.surahName": {
      pill: { title: "The surah's name", body: "Now in the mushaf's own calligraphy. Tap it to jump to any surah, juz or hizb." },
    },
    "viewer.similarSheet": {
      button: { title: "Similar verses", body: "Verses sharing three or more words in a row with this one, the shared words in gold." },
    },
    surahJuz: {
      tabs: { title: "Browse your way", body: "By surah, by juz, or by hizb and its quarters." },
    },
    search: {
      input: { title: "Search the Quran", body: "Type words from a verse to find it in the mushaf." },
      recents: { title: "Recent searches", body: "Tap a previous search to run it again." },
    },
    "search.voice": {
      mic: { title: "Search by reciting", body: "Tap the mic and recite any part of a verse to find it. It works offline." },
    },
    quizList: {
      ayah: { title: "Complete the Verse", body: "You see the start of a verse and finish it from memory." },
      mutashabihat: { title: "Similar Verses", body: "Tell similar verses apart and complete the right one." },
      nehayat: { title: "Verse Endings", body: "Pick the correct ending of a verse after the pause mark." },
    },
    quizSetup: {
      mode: { title: "Simple or advanced", body: "Advanced lets you combine several ranges." },
      scope: { title: "Scope", body: "Test yourself on surahs, pages or juz." },
      count: { title: "Questions", body: "Choose how many questions to answer." },
      start: { title: "Start", body: "Start the quiz when you're ready." },
    },
    "quizSetup.crossSurah": {
      tab: { title: "Between surahs only", body: "On Advanced, pick ranges in two or more surahs, then turn on Between surahs only to be asked about look-alikes across surahs." },
    },
    azkar: {
      mine: { title: "My Azkar", body: "Azkar you star are collected here." },
      progress: { title: "Your progress", body: "Each category shows how much you've completed." },
    },
    "azkar.passages": {
      morning: { title: "Qur'an in full", body: "Ayat al-Kursi, the last three surahs and the end of Al-Baqarah now show in full in their azkar." },
    },
    azkarCategory: {
      counter: { title: "Counter", body: "Tap once for each repetition until the count is complete." },
      star: { title: "Add to My Azkar", body: "Star a zikr to keep it in My Azkar." },
      swipe: { title: "Start over", body: "Swipe a card sideways to reset its counter." },
      ref: { title: "Source", body: "See where this zikr comes from." },
    },
    hifzSetup: {
      add: { title: "What you know", body: "Add the surahs, juz or pages you've memorized." },
      goal: { title: "Per-session goal", body: "Set how much to review in each session." },
      generate: { title: "Build your plan", body: "Rafeeq splits what you know into review sessions." },
    },
    hifzDashboard: {
      hero: { title: "Swipe for more", body: "Swipe the card to see your stats and best plans." },
      streak: { title: "Your streak", body: "Tap to see your run of consecutive days." },
      sessions: { title: "All sessions", body: "See every session in your plan and mark what's done." },
    },
    "hifzDashboard.today": {
      chip: { title: "Sessions today", body: "Tap to see what you finished today, and open any session in the Quran or quiz yourself on it." },
    },
    "hifzDashboard.streakCare": {
      streak: { title: "Streak reminder", body: "Tap your streak to pick a time for a daily Hifz reminder." },
      restore: { title: "Restore your streak", body: "Win back a long streak you lost with sessions on days in a row." },
    },
    hifzSessions: {
      done: { title: "Mark it done", body: "Tick a session off when you finish it." },
      open: { title: "Review & test", body: "Open a session in the mushaf, or quiz yourself on it once it's done." },
    },
    more: {
      cards: { title: "More of Rafeeq", body: "Prayer times & Qibla, the Worship Tracker, Feelings, Account and Settings." },
    },
    feelings: {
      grid: { title: "How are you feeling?", body: "Pick a feeling to read verses and duas for it." },
    },
    "feelings.new": {
      lonely: { title: "Lonely", body: "New: verses and duas for when you feel alone." },
      guilty: { title: "Guilty & regretful", body: "New: verses and duas for when you regret a sin, hoping for Allah's forgiveness." },
    },
    "feelings.detail": {
      verse: { title: "Verses for you", body: "Tap a verse to open it in the Quran." },
      duas: { title: "Duas", body: "Duas to say at such times, each with its source." },
    },
    "prayerTimes.setup": {
      grant: { title: "Your location", body: "Allow location access to work out prayer times and the Qibla." },
    },
    prayerTimes: {
      next: { title: "Next prayer", body: "Time left until the next prayer." },
      compass: { title: "Turn on the compass", body: "Tap here and allow access when your iPhone asks, so the needle can point to the Kaaba." },
      qibla: { title: "Qibla", body: "Turn your phone until the needle points to the Kaaba." },
      options: { title: "Options", body: "Calculation method, madhab and which times to show." },
    },
    "prayerTimes.alarms": {
      menu: { title: "Prayer alarms", body: "Set alarms before or after any prayer here. They ring every day, even with the app closed." },
    },
    "prayerTimes.calendar": {
      button: { title: "Hijri calendar", body: "The Hijri month with its Gregorian dates, and the upcoming occasions with a countdown to the next." },
    },
    tracker: {
      item: { title: "Log it", body: "Tap an act of worship once you've done it." },
      locked: { title: "Not yet", body: "Each act unlocks when its time comes in." },
      shortcut: { title: "Shortcut", body: "Long-press azkar or Quran items to open them directly." },
      strip: { title: "Past days", body: "Pick a day from the week or the calendar to review or edit it." },
      header: { title: "Settings & help", body: "Choose what to track and how much each part counts, and read how scoring works." },
    },
    bookmarks: {
      tabs: { title: "Your bookmarks", body: "Saved pages and verses, and listening sessions you can resume." },
    },
    "bookmarks.pages": {
      save: { title: "Save your page", body: "Save the page open in the mushaf, then find it in the Pages tab." },
    },
    settings: {
      look: { title: "Language & look", body: "Switch between Arabic and English, and between night and day mode." },
      sync: { title: "Offline content", body: "Rafeeq keeps content up to date; you can also sync now." },
      reminders: { title: "Prayer reminders", body: "Get notified when each prayer time comes in." },
      remindersIos: {
        title: "Prayer reminders",
        body: "Get notified when each prayer time comes in. Open Rafeeq at least once a week so your reminders keep coming.",
      },
      tours: { title: "Tours & tips", body: "Replay the welcome slides and page tips from here." },
    },
    "settings.mushaf": {
      select: { title: "Mushaf type", body: "Choose Madani 1405 or 1421 after seeing a page from each. Both have the same tajweed colours." },
    },
    "settings.fasting": {
      switch: { title: "Sunnah fasting reminders", body: "A reminder the night before Sunnah fasting days, like Mondays, Thursdays and the White Days." },
    },
    "settings.widgets": {
      section: {
        title: "Home-screen widgets",
        body: "Put the verse of the day, your Hifz streak, the worship tracker or the azkar on your home screen.",
      },
    },
    widgets: {
      list: { title: "Style your widgets", body: "Add a widget to your home screen, then tap the gear beside it to change its look." },
    },
    mushafType: {
      cards: { title: "Mushaf type", body: "Swipe to see the same page in each Mushaf, then tap the one you read from." },
    },
    tafsirLibrary: {
      library: { title: "Tafsir library", body: "Download a tafsir to read offline." },
      downloaded: { title: "Your tafsirs", body: "Downloaded tafsirs — remove or re-download them here." },
    },
    account: {
      notes: { title: "Your notes", body: "All your verse notes in one place." },
      backup: { title: "Backup", body: "Export your data and restore it on another device." },
      streak: { title: "Protect your streak", body: "Use a freeze to keep your streak on a day you miss." },
    },
    "account.sync": {
      identity: {
        title: "Your account",
        body: "Sign in or out here. Once you're signed in, this card shows when your data last synced.",
      },
    },
  },
  releases: {
    prayerAlarms: {
      title: "Prayer alarms",
      body: "Set alarms that ring before or after a prayer, like suhoor before Fajr, and follow the prayer times every day. Limit them to certain days or to Ramadan.",
    },
    feelings: {
      title: "Feelings",
      body: "Pick how you feel and read verses and duas for it.",
    },
    accountSync: {
      title: "Account and sync",
      body: "Sign in and your notes, Hifz progress, worship tracker and settings sync across your phones.",
    },
    hijriCalendar: {
      title: "Hijri calendar",
      body: "On the prayer times page: the Hijri month with its Gregorian dates, and the upcoming occasions with a countdown to the next.",
    },
    playbackRepeat: {
      title: "Repeat and pause between verses",
      body: "Repeat a verse or the range up to 20 times, and add a pause between verses to repeat after the reciter. Your custom range is kept as a quick pick, and downloads are managed from the same settings.",
    },
    landscapeReading: {
      title: "Read in landscape",
      body: "Turn your phone sideways in the Mushaf for larger Quran text. A thin gold line on each page's outer edge shows whether it's a right or left page, like a printed Mushaf.",
    },
    similarVerses: {
      title: "Similar verses",
      body: "Long-press a verse to see the verses that resemble it, with the shared words picked out. Works offline.",
    },
    mushaf1405: {
      title: "Madani 1405 Mushaf",
      body: "New: the Madani 1405 Mushaf, with the same tajweed colours. Choose it in Settings.",
    },
    hifzStreakCare: {
      title: "Your Hifz streak",
      body: "Pick a time for a daily Hifz reminder, and win back a long streak you lost. You can now edit page ranges in your memorized list too.",
    },
    fastingReminders: {
      title: "Sunnah fasting reminders",
      body: "A reminder the night before Mondays, Thursdays, the White Days, Arafah, Ashura and more. Turn it on in Settings.",
    },
    quizCrossSurah: {
      title: "Similar Verses between surahs",
      body: "In the Similar Verses quiz, choose Between surahs only to be asked about look-alikes across two or more surahs. A quiz in progress now waits for you when you switch tabs.",
    },
    mushafType: {
      title: "Choose your Mushaf by sight",
      body: "A new Mushaf type page in Settings shows the same page from the Madani 1405 and 1421 side by side, so you can pick the one you read from.",
    },
    homeWidgets: {
      title: "New home-screen widgets",
      body: "Verse of the day, Hifz streak, worship tracker, and morning & evening azkar. Add them from Settings › Widgets, and long-press Rafeeq's icon for shortcuts.",
    },
    feelingsLonelyGuilty: {
      title: "New feelings",
      body: "Feelings now has Lonely, and Guilty & regretful, with verses and duas for each.",
    },
    azkarFullPassages: {
      title: "Qur'an passages in full",
      body: "Ayat al-Kursi, Al-Ikhlas, Al-Falaq, An-Nas, the end of Al-Baqarah and more now show in full in the azkar, not just their opening words.",
    },
    freeRecite: {
      title: "Recite mode is free",
      body: "No subscription any more. Your recitation is recognised on your phone, so your voice never leaves it, and it works offline.",
    },
    freeSync: {
      title: "Sync is free",
      body: "Sign in and choose to sync: your notes, Hifz progress, worship tracker and settings follow you to your other phones.",
    },
    voiceSearch: {
      title: "Search by reciting",
      body: "Recite any part of a verse in Search and Rafeeq finds it. It happens on your phone and works offline.",
    },
    savedPages: {
      title: "Save mushaf pages",
      body: "Save the page you stopped at from Bookmarks, and return to it from the new Pages tab.",
    },
    widgetLooks: {
      title: "Widgets, your way",
      body: "One page in Settings for every home-screen widget. Tap the gear to change the background, transparency, colours and text size.",
    },
    surahCalligraphy: {
      title: "Surah names in calligraphy",
      body: "The name at the top of the mushaf now matches the one on its pages. Pages also fit your screen better, and the bottom bar hides while you type.",
    },
    tajweedNotes: {
      title: "Tajweed notes as you recite",
      body: "An orange line marks a word that missed its madd, ghunnah or qalqalah, with a review after you stop. These are hints, and some slips are missed.",
    },
    seekAnywhere: {
      title: "Go to any point of a surah",
      body: "Move the playback bar in your car or on your phone's media card, and the recitation continues from exactly there, even mid-verse.",
    },
    reciteKeepsUp: {
      title: "Recite mode keeps up with you",
      body: "Recite without pausing between verses and Rafeeq follows you more steadily. It also no longer closes so soon when you stop to remember.",
    },
    reciteRecordings: {
      title: "Hear your own recitation",
      body: "Recite mode records you on your phone, so you can hear your slips and see them on the mushaf. You can save 10 recitations.",
    },
    recitePauses: {
      title: "Step away and carry on",
      body: "A call, or leaving the app, now pauses your recitation. Come back within 10 minutes and it goes on from where you were.",
    },
  },
  settings: {
    section: "Tours & tips",
    welcome: "Welcome slides",
    welcomeDesc: "See the app introduction again",
    tips: "Page tips",
    tipsDesc: "Show tips again as you visit each page",
    tipsDone: "Tips will show again as you visit each page.",
    whatsNew: "What's new",
    whatsNewDesc: "The latest features",
    show: "Show",
    replay: "Replay",
  },
};

export const ONBOARDING_COPY: Record<Lang, OnboardingCopy> = { ar, en };
