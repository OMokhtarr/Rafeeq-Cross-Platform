import React, { useEffect, useState } from "react";
import "./TajweedInfoModal.css";

// ── Tajweed Info Modal ────────────────────────────────────────────────────────
interface TajweedRule {
  color: string;
  titleAr: string;
  subtitleAr: string;
  bodyAr: string;
  titleEn: string;
  subtitleEn: string;
  bodyEn: string;
}

const TAJWEED_RULES: TajweedRule[] = [
  {
    color: "#c0392b",
    titleAr: "مد ٦ حركات",
    subtitleAr: "مد لازم",
    bodyAr:
      'يشير اللون الأحمر الداكن إلى المد اللازم بمقدار ٦ حركات. مثال: "الضَّالِّين"',
    titleEn: "Madd: 6",
    subtitleEn: "Necessary Prolongation",
    bodyEn:
      'The dark red color indicates necessary prolongation, where the elongation is 6 vowels. This applies in cases like مد لازم (Madd Laazim). Example: "الضَّالِّين"',
  },
  {
    color: "#e91e8c",
    titleAr: "مد ٤ أو ٥ حركات",
    subtitleAr: "مد واجب",
    bodyAr: 'يشير اللون الزهري للمد بمقدار ٤ أو ٥ حركات. مثال: "سماء"',
    titleEn: "Madd: 4 or 5",
    subtitleEn: "Obligatory Prolongation",
    bodyEn:
      'The pink color signifies obligatory prolongation, typically 4 or 5 vowels, depending on the context. This could include مد واجب متصل (Madd Wajib Muttasil). Example: Words like "سماء"',
  },
  {
    color: "#e67e22",
    titleAr: "مد ٢ أو ٤ أو ٦ حركات",
    subtitleAr: "مد جائز",
    bodyAr:
      'اللون البرتقالي يشير لإمكانية المد بمقدار حركتين أو ٤ أو ٦ حركات في حالة المد العارض للسكون. مثال: عند الوقف على كلمة "العالمين"',
    titleEn: "Madd: 2, 4, or 6",
    subtitleEn: "Permissible Prolongation",
    bodyEn:
      'The orange color marks elongations that vary between 2, 4, or 6 vowels. This occurs in situations like مد عارض للسكون (Madd \'Aarid Li-Sukoon). Example: At the end of "العالمين" when stopping.',
  },
  {
    color: "#f0c040",
    titleAr: "مد طبيعي حركتين",
    subtitleAr: "مد طبيعي",
    bodyAr: 'اللون الأصفر يمثل المد الطبيعي بمقدار حركتين. مثال: "عَظِيم"',
    titleEn: "Madd: 2",
    subtitleEn: "Normal Prolongation",
    bodyEn:
      'The yellow color represents a simple elongation of 2 vowels. This applies to مد طبيعي (Madd Tabee\'i). Example: "عَظِيم"',
  },
  {
    color: "#27ae60",
    titleAr: "غنة",
    subtitleAr: "صوت الغنة مع أحكام النون والميم",
    bodyAr:
      "يشير اللون الأخضر لصوت الغنة الذي يخرج من الخيشوم عند النطق بحرفي النون والميم. يُقدر زمنها عادة بمقدار حركتين وتحدث مع أحكام النون الساكنة والتنوين وأحكام الميم الساكنة:\n\n• في حالة النون والميم المشددتين، مثل (فَإِنَّهم)\n\n• في حالة الإقلاب عندما تأتي باء (ب) بعد نون ساكنة أو تنوين (نٌ / ـٌ)، يتم تحويل النون الساكنة/ التنوين إلى ميم مع إعطائها زمن للغنة\nأمثلة:\n(مِن بَعد) قلب النون لميم فتنطق (مِمـبَعد)\n(سَمِيعٌ بَصِير) نقلب التنوين لميم فتنطق (سَميعـمـبَصير)\n\n• في حالة الإخفاء الحقيقي عندما يأتي حرف من حروف الإخفاء الخمسة عشر (ص، ذ، ث، ك، ج، ش، ق، س، د، ط، ز، ف، ت، ض، ظ) بعد نون ساكنة أو تنوين (نٌ / ـٌ) يتم إخفاء صوت النون مع الإبقاء على صوت الغنة\nأمثلة:\n(أَن تَخشَوه) تخفى النون مع إعطاء زمن للغنة ثم يتم نطق التاء (أَ ـتَخشَوه)\n(كُتُبٌ قَيِّمَة) تخفى النون مع إعطاء زمن للغنة ثم يتم نطق القاف (كُتُبٌـقَيِّمَة)\n\n• في حالة الإدغام عندما يأتي حرف من حروف الإدغام الجزئي (ينمو) بعد نون ساكنة أو تنوين (ن / ـٌ) فتدغم النون الساكنة بما بعدها إدغاما جزئيًا\nأمثلة:\n(مَن يَقُول) تدغم النون بالياء مع إعطاء زمن للغنة فتنطق (مِيـيَقول)\n(رَحِيمٌ وَدُود) يدغم التنوين في الواو مع إعطاء زمن للغنة فتنطق (رَحِيمُـوَدود)\n\n• في حالة الإخفاء الشفوي عندما تأتي (ب) بعد ميم ساكنة (م) يتم نطقها مع إعطاء زمن للغنة\nأمثلة:\n(وَآمَنتُم بِرَسُلي) يتم إعطاء لغنة الميم فتنطق (وَآمـتُمـبِرَسُلي)",
    titleEn: "Ghunnah",
    subtitleEn: "Nasalization",
    bodyEn:
      'The green color indicates Ghunnah, a nasal sound that resonates from the nose and lasts for two vowels. Ghunnah occurs in several cases:\n\n• When ن (Noon) or م (Meem) carries shaddah (emphasis), such as in فَإِنَّهُم.\n\n• When Noon Sakinah (نْ) or Tanween (ـٌ) is followed by Baa (ب), a small Meem (م) is added and pronounced with Ghunnah. This is known as Iqlaab (inversion).\nExamples:\nمِن بَعد — Pronounced as "Mimba\'d", with Ghunnah on the second Meem (م).\nسَمِيعٌ بَصِير — Pronounced as "Sami\'um Basir", where the Tanween is converted into Meem with Ghunnah.\n\n• When Noon Sakinah (نْ) or Tanween (ـٌ) is followed by one of the fifteen letters of Ikhfaa\' (ث، ج، د، ذ، ز، س، ش، ص، ض، ط، ظ، ف، ق، ك، ت). In these cases, the sound of the Noon (ن) or Tanween (ـٌ) is hidden (the tongue does not touch the roof of the mouth) and it is pronounced instead with Ghunnah.\nExamples:\nأَن تَخشَوه\nكُتُبٌ قَيِّمَة\n\n• When the letters of Idghaam with Ghunnah (Yaa ي, Noon ن, Meem م, and Waw و) follow a Noon Sakinah (نْ) or Tanween (ـٌ), they are pronounced with Ghunnah.\nExamples:\nمَن يَقُول — Pronounced as "Mayyaqool" (Noon merges into Yaa with Ghunnah).\nرَحِيمٌ وَدُود — Pronounced as "Rahiimuw-waduud" (Tanween merges into Waw with Ghunnah).\n\n• When Meem Sakinah (مْ) is followed by a Baa (ب), it is pronounced with a nasalized Meem sound (م). Known as Ikhfaa\' Shafawi, an example of this is: وَآمَنتُم بِرَسُلي',
  },
  {
    color: "#5dade2",
    titleAr: "قلقلة",
    subtitleAr: "صوت صدى",
    bodyAr:
      'يوضح اللون السماوي حروف القلقلة المجموعة في (قطب جد) عندما تكون ساكنة (مثل، "أحد"). عند النطق بها يصاحبها نبرة قوية، خصوصا عندما تكون في آخر الكلمة ويتم الوقف عليها.',
    titleEn: "Qalqala",
    subtitleEn: "Echoing Sound",
    bodyEn:
      'The light blue color identifies the letters of Qalqala (ق ط ب ج د) when they have سكون (e.g., "أحد"). These letters are pronounced with a slight echo or bouncing sound, especially at the end of a verse or pause.',
  },
  {
    color: "#2980b9",
    titleAr: "تفخيم",
    subtitleAr: "ثقل في النطق بالحروف المفخمة",
    bodyAr:
      'يوضح اللون الأزرق مواضع تفخيم حرف الراء بالإضافة لجميع حروف الاستعلاء المجموعة في (خص ضغط قظ) والتي دائما ما تكون مفخمة. أمثلة: "المستقيم"، "الصالحات"، "خالدين"، "الحرام".',
    titleEn: "Tafkhim",
    subtitleEn: "Emphatic Pronunciation of Heavy Letters",
    bodyEn:
      'The dark blue color highlights ر (Ra\') when pronounced with tafkhim (a heavy, emphatic sound), as well as all other letters of isti\'laa (elevation), which include: خ، ص، ض، غ، ط، ق، ظ. These letters are pronounced with a full, resonant sound. Examples: "الحرام", "خالدين", "الصالحات","المستقيم".',
  },
  {
    color: "#95a5a6",
    titleAr: "حرف لا ينطق",
    subtitleAr: "حرف مهمل في النطق",
    bodyAr:
      "يوضح اللون الرمادي الحروف والتشكيل الذي لا يُنطق ويتم إدغامه/استيعابه ولا يساهم بصوت أثناء التلاوة. أمثلة: لام الشمس في (الشمس)، ونون كان لم (كان لم يسجد) تُنطق كـ (كاللم).",
    titleEn: "Silent",
    subtitleEn: "Unannounced Pronunciation",
    bodyEn:
      "The grey color highlights letters that are silent and diacritics that are merged/assimilated and do not contribute any sound during recitation. Examples include the ل in الشمس and the ن in كان لم pronounced as كالّم instead.",
  },
];

interface TajweedInfoModalProps {
  open: boolean;
  onClose: () => void;
  isNight: boolean;
  lang: string;
  isRTL: boolean;
}

const TajweedInfoModal: React.FC<TajweedInfoModalProps> = ({
  open,
  onClose,
  isNight,
  lang,
  isRTL,
}) => {
  const [expanded, setExpanded] = useState<number | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const isAr = lang === "ar";

  return (
    <div
      className={"tjm-backdrop" + (isNight ? " tjm--night" : "")}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      dir={isRTL ? "rtl" : "ltr"}
    >
      <div className="tjm-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="tjm-handle" />
        <div className="tjm-header">
          <span className="tjm-title">
            {isAr ? "دليل ألوان التجويد" : "Tajweed Color Guide"}
          </span>
          <button className="tjm-close" onClick={onClose} aria-label="Close">
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
        <div className="tjm-body">
          {TAJWEED_RULES.map((rule, i) => {
            const isOpen = expanded === i;
            return (
              <div
                key={i}
                className={"tjm-rule" + (isOpen ? " tjm-rule--open" : "")}
              >
                <button
                  className="tjm-rule-header"
                  onClick={() => setExpanded(isOpen ? null : i)}
                >
                  <span
                    className="tjm-dot"
                    style={{ background: rule.color }}
                  />
                  <div className="tjm-rule-titles">
                    <span className="tjm-rule-title">
                      {isAr ? rule.titleAr : rule.titleEn}
                    </span>
                    <span className="tjm-rule-subtitle">
                      {isAr ? rule.subtitleAr : rule.subtitleEn}
                    </span>
                  </div>
                  <svg
                    className="tjm-chevron"
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  >
                    <polyline points="18 15 12 9 6 15" />
                  </svg>
                </button>
                {isOpen && (
                  <div className="tjm-rule-body">
                    {(isAr ? rule.bodyAr : rule.bodyEn)
                      .split("\n")
                      .map((line, j) =>
                        line === "" ? <br key={j} /> : <p key={j}>{line}</p>,
                      )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default TajweedInfoModal;
