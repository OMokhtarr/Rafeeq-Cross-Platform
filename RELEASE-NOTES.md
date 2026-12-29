# Release Notes

Play Console "What's new" text, one section per build, newest first.
`npm run play:release` reads the section matching the `versionCode` in `android/app/build.gradle` and fills in the
release; or paste the release name and the block into the release form by hand.
Play caps the release name at **50 characters** and each language at **500 characters**.
The release name is only shown in Play Console, never to users.

---

## 1.1.0 (versionCode 36) — 2026-12-29

**Release name:** `36 (1.1.0)`

Replaces 35, which was never uploaded: on a phone the note before the first
recording closed at the same tap that opened it, so recite mode could not be
started. 35 must not be uploaded. The notes are those of 35, as nobody got it.
No new plugin and no new What's new card. Not yet tried on a phone: start a
first recitation on a fresh install (the note stays until OK), then go through
"Recordings of recite sessions" in `TODO.md`.

```
<en-US>
• New: hear your own recitation after recite mode, see your slips on the mushaf, and save up to 10
• Mistakes and tajweed notes are counted apart
• A call or leaving the app pauses your recitation
• Recite mode is free, works offline and keeps up without pauses
• Rafeeq is completely free, no subscription
• Search by reciting part of a verse
• Free sync of your notes, Hifz and settings
• Save mushaf pages, customise every widget
• Move to any point of a surah in the car
</en-US>
<ar>
• جديد: استمع إلى تسميعك بعد أن تنتهي، وشاهد أخطاءك على المصحف، واحفظ حتى ١٠ تسميعات
• عدّاد للأخطاء وآخر لملاحظات التجويد
• يتوقف التسميع مؤقتًا عند المكالمة أو الخروج من التطبيق
• وضع التسميع مجاني، يعمل دون اتصال ويتابعك دون توقف
• رفيق مجاني بالكامل، بلا اشتراك
• البحث بتلاوة جزء من آية
• مزامنة ملاحظاتك وحفظك وإعداداتك مجانًا
• حفظ صفحات المصحف وتخصيص كل الأدوات
• انتقل إلى أي موضع من السورة في السيارة
</ar>
```

---

## 1.1.0 (versionCode 35) — 2026-12-29

**Release name:** `35 (1.1.0)`

New since 34: recite mode records the recitation on the phone, to hear it back
and save up to 10, with mistakes and tajweed notes counted apart and shown on
the mushaf; and a call or leaving the app pauses it (PR #178). The rest of the
notes sum up 30 to 34, for everyone coming from 29 or from closed testing. No
new plugin. The privacy policy that covers the recordings is live since
2026-12-29. First build of PR #178's Kotlin, and not yet tried on a phone: go
through "Recordings of recite sessions" in `TODO.md`. The in-app What's new
deck gets two cards: hearing your recitation, and stepping away from it.

```
<en-US>
• New: hear your own recitation after recite mode, see your slips on the mushaf, and save up to 10
• Mistakes and tajweed notes are counted apart
• A call or leaving the app pauses your recitation
• Recite mode is free, works offline and keeps up without pauses
• Rafeeq is completely free, no subscription
• Search by reciting part of a verse
• Free sync of your notes, Hifz and settings
• Save mushaf pages, customise every widget
• Move to any point of a surah in the car
</en-US>
<ar>
• جديد: استمع إلى تسميعك بعد أن تنتهي، وشاهد أخطاءك على المصحف، واحفظ حتى ١٠ تسميعات
• عدّاد للأخطاء وآخر لملاحظات التجويد
• يتوقف التسميع مؤقتًا عند المكالمة أو الخروج من التطبيق
• وضع التسميع مجاني، يعمل دون اتصال ويتابعك دون توقف
• رفيق مجاني بالكامل، بلا اشتراك
• البحث بتلاوة جزء من آية
• مزامنة ملاحظاتك وحفظك وإعداداتك مجانًا
• حفظ صفحات المصحف وتخصيص كل الأدوات
• انتقل إلى أي موضع من السورة في السيارة
</ar>
```

---

## 1.1.0 (versionCode 34) — 2026-12-28

**Release name:** `34 (1.1.0)`

New since 33: recite mode keeps following, and stays open, when you recite
without pausing (PR #174). The iPhone compile fix (PR #175) changes nothing on
Android. The rest of the notes sum up 30 to 33, for everyone coming from 29 or
from closed testing. No new plugin. First build of PR #174's Kotlin, and not
yet tried on a phone: go through "Recitation that never pauses" in `TODO.md`.
The in-app What's new deck gets one card: recite mode keeps up with you.

```
<en-US>
• Recite mode keeps following when you recite without pausing, and no longer closes so soon
• Rafeeq is completely free, no subscription
• Recite mode works on your phone, offline
• Tajweed notes hint at missed madd, ghunnah and qalqalah
• Search by reciting part of a verse
• Free sync of your notes, Hifz and settings
• Save mushaf pages in Bookmarks
• Customise every home-screen widget
• Move to any point of a surah in the car or on the media card
</en-US>
<ar>
• وضع التسميع يتابعك وأنت تقرأ دون توقف، ولم يعد يُغلق سريعًا
• رفيق مجاني بالكامل، بلا اشتراك
• وضع التسميع يعمل داخل هاتفك ودون اتصال
• ملاحظات التجويد تنبّهك إلى المد والغنة والقلقلة الناقصة
• البحث بتلاوة جزء من آية
• مزامنة ملاحظاتك وحفظك وإعداداتك مجانًا
• حفظ صفحات المصحف في المحفوظات
• تخصيص كل أدوات الشاشة الرئيسية
• انتقل إلى أي موضع من السورة في السيارة أو من بطاقة التشغيل
</ar>
```

---

## 1.1.0 (versionCode 33) — 2026-12-27

**Release name:** `33 (1.1.0)`

The production release of everything since 29. These notes therefore sum up
30, 31 and 32, which only reached closed testing. New since 32: seeking in the
car and on the media card lands on the chosen second (PR #168); tajweed notes
in recite mode, on Tasmee 0.8.1 (PR #172 and the tajweed notes PR); the mic in
the quiz answer bar and the page staying put with the keyboard open (PR #170);
the right hizb in quizzes (PR #171). Rebuilt with the same versionCode, as 33
had not been uploaded. No new plugin. Checked on an emulator, not yet in a car: pick a long surah, seek
straight away, then into the middle of a long verse, with the phone locked.
Before production, go through "Free release" in `TODO.md` (store forms and
texts); turn off the subscriptions once this build is live.
The in-app What's new deck gets two cards: tajweed notes, and moving within a
surah.

```
<en-US>
• Rafeeq is now completely free, no subscription
• Recite mode works on your phone, offline
• New: tajweed notes hint at missed madd, ghunnah and qalqalah as you recite, with a review after you stop
• Search by reciting part of a verse
• Free sync of your notes, Hifz and settings
• Save mushaf pages in Bookmarks
• Customise every home-screen widget
• Move to any point of a surah in the car or on the media card
• Pages fit your screen better, plus many fixes
</en-US>
<ar>
• رفيق الآن مجاني بالكامل، بلا اشتراك
• وضع التسميع يعمل داخل هاتفك ودون اتصال
• جديد: ملاحظات التجويد تنبّهك إلى المد والغنة والقلقلة الناقصة أثناء التسميع، مع مراجعة بعد التوقف
• البحث بتلاوة جزء من آية
• مزامنة ملاحظاتك وحفظك وإعداداتك مجانًا
• حفظ صفحات المصحف في المحفوظات
• تخصيص كل أدوات الشاشة الرئيسية
• انتقل إلى أي موضع من السورة في السيارة أو من بطاقة التشغيل
• الصفحات أرتب في شاشتك، مع إصلاحات كثيرة
</ar>
```

---

## 1.1.0 (versionCode 32) — 2026-12-24

**Release name:** `32 (1.1.0)`

Changes since 31 (PRs #162–#165; iOS-only work is left out). Web code only, no
new plugin. Check typing in Search, a quiz and a verse note, the mushaf toolbar
with verses hidden, and the end of Prayer Times, Settings and the tracker. If
30 and 31 never reach production, add their main points to these notes when
promoting this build.
The in-app What's new deck gets one card: surah names in calligraphy.

```
<en-US>
• The surah name at the top of the mushaf now appears in the mushaf's own calligraphy
• The bottom bar no longer covers the page while you type in search and quizzes
• Pages fit your screen better, without empty gaps at the top and bottom
• Clearer mushaf toolbar while verses are hidden
• In Arabic, playback settings show surah, page and juz numbers in Arabic digits
• Settings shows the correct app version
</en-US>
<ar>
• اسم السورة أعلى المصحف يظهر الآن بخط المصحف نفسه
• الشريط السفلي لم يعد يغطي الصفحة أثناء الكتابة في البحث والاختبارات
• الصفحات أرتب في شاشتك، دون فراغات زائدة في الأعلى والأسفل
• شريط المصحف أوضح عند إخفاء الآيات
• أرقام السور والصفحات والأجزاء بالعربية في إعدادات التشغيل
• الإعدادات تعرض إصدار التطبيق الصحيح
</ar>
```

---

## 1.1.0 (versionCode 31) — 2026-12-24

**Release name:** `31 (1.1.0)`

Changes since 30 (PRs #155–#160). Adds the `@capacitor/share` plugin, so run
`npx cap sync android` before building. First release build with the widget
page and player speed Kotlin: check each widget's gear, the speed in the car,
and search by voice with a real recitation. If 30 never reaches
production, add its main points to these notes when promoting this build.
The in-app What's new deck gets three cards: search by reciting, saved pages
and widget looks.

```
<en-US>
• Search by reciting: recite part of a verse and Rafeeq finds it, offline
• Save mushaf pages and find them in the new Pages tab in Bookmarks
• All widgets on one page in Settings, each with its own background, colours and text size
• Share Rafeeq or rate it from the Account page
• Simpler Settings, with all reminders under Notifications
• Fixed long bookmark lists that did not scroll, and playback speed not being kept, including in the car
</en-US>
<ar>
• البحث بالتلاوة: اتلُ جزءًا من آية ليجدها رفيق، ودون اتصال
• احفظ صفحات المصحف وارجع إليها من تبويب الصفحات في المحفوظات
• كل أدوات الشاشة الرئيسية في صفحة واحدة بالإعدادات، ولكل أداة خلفيتها وألوانها وحجم نصها
• شارك رفيق أو قيّمه من صفحة الحساب
• إعدادات أبسط، والتذكيرات كلها تحت الإشعارات
• إصلاح قوائم المحفوظات الطويلة التي لم تكن تتحرك، وسرعة التلاوة التي لم تكن تُحفظ، في السيارة أيضًا
</ar>
```

---

## 1.1.0 (versionCode 30) — 2026-12-23

**Release name:** `30 (1.1.0)`

Changes since 29 (PRs #139–#153; iOS-only work is left out). The free release:
the RevenueCat plugins are gone and recite runs on the phone with Tasmee, so
run `npx cap sync android` before building. First release build with the
recite Kotlin: check recite in the viewer and both quizzes, in airplane mode
too. Update the store forms and turn off the subscriptions as `TODO.md`,
"Free release", says.
The in-app What's new deck gets two cards: free recite and free sync.

```
<en-US>
• Rafeeq is now completely free: no subscription
• Recite mode works on your phone, offline, and your voice never leaves it
• Sync your notes, Hifz and settings for free, once you sign in and agree
• Restore a lost Hifz streak, free
• Surah, juz and hizb lists: calligraphic surah names, and your last tab is remembered
• Clearer play and recite button
• Fixed clock format in notifications and digits on the alarm's snooze button
</en-US>
<ar>
• رفيق الآن مجاني بالكامل، بلا اشتراك
• وضع التسميع يعمل داخل هاتفك ودون اتصال، ولا يغادره صوتك
• مزامنة ملاحظاتك وحفظك وإعداداتك مجانًا بعد تسجيل الدخول وموافقتك
• استعادة سلسلة الحفظ مجانًا
• قوائم السور والأجزاء والأحزاب: أسماء السور بخط المصحف، مع تذكّر آخر تبويب
• زر أوضح للاستماع والتسميع
• إصلاح تنسيق الوقت في الإشعارات والأرقام في زر الغفوة
</ar>
```

---

## 1.1.0 (versionCode 29) — 2026-12-19

**Release name:** `29 (1.1.0)`

Changes since 28 (PRs #130–#134, #136, #137; the iOS work in #120–#129 and
#135 is left out of these Android notes). Adds the
`@capacitor/local-notifications` and `@capgo/nativegeocoder` plugins (for
iOS, but Capacitor registers them on Android too): run `npx cap sync android`
before building, or a stale `capacitor.plugins.json` leaves every plugin
unregistered. First build with the widget Kotlin from #132 and the
locked-screen repeat from #134, neither compiled before merging: check the
four new widgets, the app-icon shortcuts and verse repeat with the screen off.
Resource shrinking (`shrinkResources`) is also on from this build, following
Play's R8 advice: check that the launch screen, widget previews in the
launcher's picker, notification icons (prayer, alarm, playback) and the
Android Auto icons still show.
The in-app What's new deck gets three cards: widgets, the two new feelings,
and the full azkar passages.

```
<en-US>
• Four new home-screen widgets: verse of the day, Hifz streak, worship tracker, and morning & evening azkar
• Add them from Settings, and long-press the app icon for shortcuts
• Prayer widget: a card for Sunnah fasting days
• Feelings: Lonely, and Guilty & regretful
• Azkar: Ayat al-Kursi, the end of Al-Baqarah and other Qur'an passages now in full
• Verse repeat keeps going with the screen locked
• Landscape pages fill the whole width
</en-US>
<ar>
• أربع أدوات جديدة للشاشة الرئيسية: آية اليوم، وسلسلة المواظبة، ومتابعة العبادات، وأذكار الصباح والمساء
• أضفها من الإعدادات، واضغط مطوّلًا على أيقونة التطبيق للاختصارات
• أداة المواقيت: بطاقة لأيام صيام السنة
• مشاعري: «الوحدة» و«الذنب والندم»
• الأذكار: آية الكرسي وخواتيم البقرة وغيرها من آيات القرآن كاملة
• يستمر تكرار الآية والشاشة مقفلة
• صفحات الوضع الأفقي تملأ عرض الشاشة
</ar>
```

---

## 1.1.0 (versionCode 28) — 2026-12-06

**Release name:** `28 (1.1.0)`

Changes since 27 (PRs #109–#116, plus the Mushaf type screen). Adds the Play In-App Updates library
(`com.google.android.play:app-update`) for the new-version card: let Gradle
sync before building. The card only appears on a Play-installed copy.
The in-app What's new deck now announces everything shipped since it was
last updated (2026-11-15): Hijri calendar, repeat/pause, landscape, similar
verses, Madani 1405, Hifz streak reminder + restore, Sunnah fasting
reminders, cross-surah quiz, and the new Mushaf type screen.

```
<en-US>
• Hijri calendar on the prayer times page, with upcoming occasions
• New Mushaf type page: see 1405 and 1421 side by side before choosing
• What's new shows the latest features
• Rafeeq tells you once when a new version is on Google Play
• Notifications, alarm screen and playback card follow the app's language
• Android Auto: page number under the surah name, precise seeking
• Fixed missing words in night mode with tajweed colours off
• City name no longer flickers on location refresh
</en-US>
<ar>
• جديد: التقويم الهجري في صفحة مواقيت الصلاة، مع المناسبات القادمة
• صفحة جديدة لنوع المصحف: شاهد مصحف ١٤٠٥ و١٤٢١ جنبًا إلى جنب قبل أن تختار
• «ما الجديد» يعرض أحدث الميزات
• ينبّهك رفيق مرة واحدة عند توفر إصدار جديد على Google Play
• الإشعارات وشاشة المنبّه وبطاقة التشغيل تتبع لغة التطبيق
• Android Auto: رقم الصفحة تحت اسم السورة، وتقديم دقيق إلى الموضع الذي تختاره
• إصلاح اختفاء كلمات وعلامات الوقف في الوضع الليلي عند إيقاف ألوان التجويد
• لم يعد اسم مدينتك يتبدّل عند تحديث الموقع
</ar>
```

---

## 1.1.0 (versionCode 27) — 2026-12-02

**Release name:** `27 (1.1.0)`

Changes since 26 (PRs #107, #108). Adds the `@capacitor/screen-orientation`
native plugin: run `npx cap sync android` before building.

```
<en-US>
• Read in landscape: turn your phone sideways in the Mushaf for larger Quran text, then scroll down the page
• A thin gold line on each page's outer edge shows whether it's a right or left page, like a printed Mushaf, also in quiz context
</en-US>
<ar>
• القراءة بالوضع الأفقي: أدر هاتفك في المصحف لتكبير خط القرآن، ثم مرّر لأسفل الصفحة
• خط ذهبي رفيع على الحافة الخارجية لكل صفحة يبيّن إن كانت يمنى أو يسرى كما في المصحف المطبوع، وفي سياق الاختبارات أيضًا
</ar>
```

---

## 1.1.0 (versionCode 26) — 2026-11-30

**Release name:** `26 (1.1.0)`

Changes since 25 (PRs #104, #105) plus the Rafeeq Pro gate
(`REACT_APP_PRO_GATE=on`): recite mode is now subscribers-only. After this
build is live, set `REQUIRE_PRO = "true"` on the token broker and deploy.

```
<en-US>
• Recite mode is now part of Rafeeq Pro, with a 7-day free trial for new subscribers
• Playback: repeat each verse or the whole range up to 20 times
• New pause between verses, so you can repeat after the reciter
• Your custom verse range is remembered as a quick pick
• Manage downloads: see saved audio, delete one surah, or clear all
• Android Auto: the speed button now shows the current speed
</en-US>
<ar>
• وضع التسميع أصبح ضمن رفيق برو، مع تجربة مجانية لمدة 7 أيام للمشتركين الجدد
• الاستماع: كرّر الآية أو النطاق كاملًا حتى 20 مرة
• جديد: مهلة بين الآيات لتردّد خلف القارئ
• يُحفظ نطاقك المخصص كاختيار سريع
• إدارة التحميلات: اعرض التلاوات المحفوظة، واحذف سورة، أو امسح الكل
• Android Auto: زر السرعة يعرض السرعة الحالية
</ar>
```

---

## 1.1.0 (versionCode 25) — 2026-11-23 · live on Google Play (production)

**Release name:** `25 (1.1.0)`

Changes since 24 (PRs #100, #101, #102). PR #102 (R8 shrinking, androidx
edge-to-edge, `@capacitor/status-bar` removed) has no visible change but
needs a full test of the release build.

```
<en-US>
• Tafsir: a new Similar verses button lists verses that share three or more words in a row with the one you're reading
• Hifz: edit the pages of a range, and overlapping ranges now merge into one
• Lost a long Hifz streak? Earn it back with a few days in a row
• Azkar counters now last the whole day and start fresh at Fajr
• Recite mode now recognises numbers in verses
• Swiping back from the edge no longer opens the verse sheet
</en-US>
<ar>
• التفسير: زر «الآيات المتشابهة» يعرض الآيات التي تشترك مع الآية في ثلاث كلمات متتالية أو أكثر
• الحفظ: عدّل صفحات أي نطاق، وتندمج النطاقات المتداخلة في نطاق واحد
• فقدت سلسلة حفظ طويلة؟ استعدها بجلسات أيام متتالية
• عدّادات الأذكار تبقى طوال اليوم وتبدأ من جديد عند الفجر
• وضع التسميع يتعرّف الآن على الأعداد في الآيات
• السحب من حافة الشاشة للرجوع لم يعد يفتح نافذة الآية
</ar>
```

---

## 1.1.0 (versionCode 24) — 2026-11-19

**Release name:** `24 (1.1.0)`

Changes since 23 (PRs #93, #94, #95). The bundle was built after #96–#99
were merged too, so 24 also shipped the Hifz streak reminder (#98, #99),
which these notes don't mention.

```
<en-US>
• New: Sunnah fasting reminders — a notification the night before Mondays, Thursdays, the White Days, Arafah, Tasu'a, Ashura and the six of Shawwal, so you can plan suhoor and your intention. Turn it on in Settings › Notifications
• Prayer alarms: sound, snooze, vibration and the Ramadan start now have their own Alarm settings page, opened from the gear icon
</en-US>
<ar>
• جديد: تذكير صيام السنة، تنبيه في الليلة السابقة للاثنين والخميس والأيام البيض وعرفة وتاسوعاء وعاشوراء والست من شوال لتجهّز سحورك ونيّتك. فعّله من الإعدادات ← التنبيهات
• منبّهات الصلاة: الصوت والغفوة والاهتزاز وبداية رمضان أصبحت في صفحة «إعدادات المنبّهات» من أيقونة الترس
</ar>
```

---

## 1.1.0 (versionCode 23) — 2026-11-19

**Release name:** `23 (1.1.0)`

Changes since 22 (PRs #90, #91, #92). Madani 1405 now draws the 1421 word
glyphs on its own lines, so its Tajweed colours are exactly 1421's, and it is
the default mushaf for anyone who has not chosen one.

```
<en-US>
• Madani 1405 is now the default mushaf, with the same Tajweed colours and letters as Madani 1421 and the same text size on every page
• The mushaf choices are now named Madani 1421 and Madani 1405
• Quizzes: switching tabs no longer loses your progress — the Quiz tab takes you back, and a "Continue your quiz" card shows where you stopped
</en-US>
<ar>
• أصبح مصحف المدينة ١٤٠٥ المصحف الافتراضي، بألوان التجويد والحروف نفسها في مصحف المدينة ١٤٢١ وبحجم خط ثابت في كل الصفحات
• أصبحت خيارات المصحف: مصحف المدينة ١٤٢١ ومصحف المدينة ١٤٠٥
• الاختبارات: التنقّل بين التبويبات لم يعد يُضيّع تقدّمك، فتبويب الاختبارات يعيدك إليه، وتظهر بطاقة «تابع اختبارك» من حيث توقّفت
</ar>
```

---

## 1.1.0 (versionCode 22) — 2026-11-18

**Release name:** `22 (1.1.0)`

Changes since 20 (PRs #87, #88, #89). Replaces versionCode 21, which was
uploaded but never sent for review: Play blocked it because the portrait
lock made `android.hardware.screen.portrait` a required feature (now
declared optional — no user-visible change).

```
<en-US>
• New mushaf: Madani 1405 with Tajweed colours, in Settings
• Mutashabihat: a new "Between surahs only" option on the Advanced tab
• Long-pressing the play button now reliably switches to recite mode, with a ring that shows the hold and a vibration when it switches
</en-US>
<ar>
• مصحف جديد: مصحف المدينة ١٤٠٥ (تجويد) بألوان التجويد، من الإعدادات
• المتشابهات: خيار جديد «بين السور فقط» في تبويب «متقدم»
• الضغط المطوّل على زر التشغيل يحوّل الآن إلى وضع التسميع بثبات، مع حلقة تُظهر مدة الضغط واهتزاز عند التحويل
</ar>
```

---

## 1.1.0 (versionCode 20) — 2026-11-15

**Release name:** `20 (1.1.0)`

Changes since 19. Recite mode now runs only on Soniox, which users can't see,
so it isn't mentioned. The Pro gate is still off, so recite mode stays free.

```
<en-US>
• Hifz: tap "Sessions Today" to see today's sessions and open any of them in the Quran or a quiz
• Quick Select: a new card plays from the current page to the end of the surah
• The Subscription card on the Account page shows your plan and renewal date
• New guided tours for Feelings, today's sessions and sign-in
• More reliable sync between your phones
• Fixed the exit message appearing when you tap near the edge of the screen
</en-US>
<ar>
• الحفظ: اضغط على «جلسات اليوم» لعرض جلسات اليوم وفتح أي منها في المصحف أو في اختبار
• اختيار سريع: بطاقة جديدة للتلاوة من الصفحة الحالية إلى آخر السورة
• بطاقة الاشتراك في صفحة الحساب تعرض خطتك وموعد التجديد
• جولات تعريفية جديدة لصفحة مشاعري وجلسات اليوم وتسجيل الدخول
• مزامنة أكثر موثوقية بين أجهزتك
• إصلاح ظهور رسالة الخروج عند اللمس قرب حافة الشاشة
</ar>
```

---

## 1.1.0 (versionCode 19) — 2026-11-08

**Release name:** `19 (1.1.0)`

Build 18 was made but never uploaded: it still bundled the Facebook SDK, which
added the advertising ID permission. 19 is 18 with Facebook (and Twitter) left
out of the sign-in plugin, so it declares no advertising ID. Nothing for users
to see in that change, so the notes below are 18's.

Changes since 17: sign-in, Pro on an account with sync, account deletion, the
Android Auto session fixes, the new Feelings page and the restyled pop-up
messages. If 17 never reached
production, its recite-mode notes still need to reach users here. Rafeeq Pro
is named here because the subscription card on the Account page is live, but
the paywall switch is still off, so recite mode stays free. If the switch is on
for this build, add a line saying recite mode is part of Rafeeq Pro.

```
<en-US>
• New: Feelings — pick how you feel and read verses and duas for it (More → Feelings)
• Sign in with Google on the redesigned Account page
• Rafeeq Pro stays with your account, and your notes, Hifz progress, worship tracker and settings sync across your phones
• Delete your account and its data from the Account page
• Android Auto: reopening Rafeeq keeps the recitation playing, and a surah picked in a reciter's folder plays that reciter
• Pop-up messages now match the app's look
</en-US>
<ar>
• جديد: مشاعري — اختر ما تشعر به واقرأ له آيات وأدعية (المزيد ← مشاعري)
• سجّل الدخول بحساب Google من صفحة الحساب بتصميمها الجديد
• يرتبط اشتراك رفيق برو بحسابك، وتتزامن ملاحظاتك وحفظك ومتابعة العبادات وإعداداتك بين أجهزتك
• حذف الحساب وبياناته من صفحة الحساب
• Android Auto: إعادة فتح رفيق لا توقف التلاوة، والسورة المختارة من مجلد قارئ تُتلى بصوته
• رسائل التنبيه بمظهر جديد يناسب التطبيق
</ar>
```

---

## 1.1.0 (versionCode 17) — 2026-10-29

**Release name:** `17 (1.1.0)`

Testing build for real Google Play purchases: the same app as 16, now with the
live RevenueCat (`goog_`) key. The paywall switch is still off, so recite stays
free and Rafeeq Pro is not announced. Keep this build on testing tracks — in
production, people could subscribe to a feature that is still free. The notes
repeat 16's, which never reached production.

```
<en-US>
• Recite mode: recited words now glow green on the mushaf and the quiz cards, and mistakes are underlined
• Recite mode finds your place from any word you start with, and follows more accurately — separated letters, repeated openings, going back
• Recited words appear sooner
• Speech engines in Settings: Deepgram or Soniox
• Account: tap your streak to see every day, month by month, and a tidier layout
</en-US>
<ar>
• وضع التسميع: تتوهّج الكلمات المسمَّعة بالأخضر في المصحف وبطاقات الاختبار، وتُميَّز الأخطاء بخط تحتها
• يحدّد وضع التسميع موضعك من أي كلمة تبدأ بها، ويتابعك بدقة أكبر في الحروف المقطّعة وتكرار المطالع والرجوع للخلف
• تظهر الكلمات المسمَّعة أسرع
• محرّكات التعرّف على الصوت في الإعدادات: Deepgram أو Soniox
• الحساب: اضغط على سلسلة الحفظ لترى كل أيامها شهرًا بشهر، مع ترتيب أوضح للأقسام
</ar>
```

---

## 1.1.0 (versionCode 16) — 2026-10-29

**Release name:** `16 (1.1.0)`

Internal-testing build: it carries Google Play Billing so the Rafeeq Pro
subscriptions can be created in Play Console. The paywall switch is off and no
RevenueCat key is active, so Rafeeq Pro is not mentioned below.

```
<en-US>
• Recite mode: recited words now glow green on the mushaf and the quiz cards, and mistakes are underlined
• Recite mode finds your place from any word you start with, and follows more accurately — separated letters, repeated openings, going back
• Recited words appear sooner
• Speech engines in Settings: Deepgram or Soniox
• Account: tap your streak to see every day, month by month, and a tidier layout
</en-US>
<ar>
• وضع التسميع: تتوهّج الكلمات المسمَّعة بالأخضر في المصحف وبطاقات الاختبار، وتُميَّز الأخطاء بخط تحتها
• يحدّد وضع التسميع موضعك من أي كلمة تبدأ بها، ويتابعك بدقة أكبر في الحروف المقطّعة وتكرار المطالع والرجوع للخلف
• تظهر الكلمات المسمَّعة أسرع
• محرّكات التعرّف على الصوت في الإعدادات: Deepgram أو Soniox
• الحساب: اضغط على سلسلة الحفظ لترى كل أيامها شهرًا بشهر، مع ترتيب أوضح للأقسام
</ar>
```

---

## 1.1.0 (versionCode 15) — 2026-10-19

**Release name:** `15 (1.1.0)`

```
<en-US>
• Recite mode: pick your speech engine in Settings — Deepgram or Soniox
• Search: open a verse's tafsir straight from its search result
• Mushaf: fixed 25 pages that started at the wrong verse; hiding verses now covers the whole page
• Tafsir: no more stray code in downloaded tafsir, and Back from Tafsir Settings returns you where you were
• Recite mode is more reliable, and content sync no longer fails for some resources
</en-US>
<ar>
• وضع التسميع: اختر محرك التعرّف على الصوت من الإعدادات — Deepgram أو Soniox
• البحث: افتح تفسير الآية مباشرة من نتيجة البحث
• المصحف: تصحيح بداية ٢٥ صفحة، وإخفاء الآيات يغطي الصفحة كاملة
• التفسير: إزالة الرموز الزائدة من التفسير المحمّل، والرجوع من إعدادات التفسير يعيدك إلى حيث كنت
• تحسين ثبات وضع التسميع، وإصلاح تعثّر مزامنة المحتوى لبعض المصادر
</ar>
```
