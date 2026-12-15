/**
 * The verses the "Verse of the day" home-screen widget cycles through.
 *
 * Hand-picked rather than drawn from the whole Quran: a verse picked at
 * random often starts mid-sentence or mid-story and means little on its own
 * on a home screen. Every verse here reads on its own: a reminder, a dua or
 * a promise. The Feelings page's verses are all in, plus more of the same
 * kind.
 *
 * Refs are "surah:ayah" or "surah:from-to". Ayah 1 is never used, because
 * Tanzil's text puts the basmala in front of it (Al-Fatihah 1:2–7 is fine).
 *
 * The widget reads android/app/src/main/assets/daily_verses.json, which
 * scripts/generate-daily-verses.mjs builds from this list. After editing the
 * list, re-run that script; dailyVerses.test.ts fails until the two agree.
 */
export const DAILY_VERSE_REFS: readonly string[] = [
  // From the Feelings page.
  "2:153", "2:155-157", "2:165", "2:186", "2:216", "2:286",
  "3:8", "3:31", "3:134", "3:135", "3:139", "3:159", "3:173",
  "4:110", "7:200", "8:2", "9:40", "9:51", "9:59", "10:58",
  "12:86", "13:28", "14:7", "16:127", "20:46", "20:82",
  "21:83-84", "21:89-90", "26:80", "27:19", "28:22", "29:69",
  "30:21", "39:10", "39:53", "42:37", "50:16", "65:3",
  "89:27-30", "93:11", "94:5-6",

  // More verses of the same kind.
  "1:2-7", "2:45", "2:110", "2:152", "2:201", "2:255", "2:261",
  "3:92", "3:185", "3:190", "3:200", "4:28", "6:162",
  "7:23", "7:56", "7:205", "10:62", "11:6", "11:114",
  "13:11", "14:40-41", "15:49", "16:18", "16:90", "16:97",
  "16:128", "17:9", "17:24", "17:82", "18:10", "18:46",
  "18:109", "20:25-28", "20:114", "20:124", "21:87", "23:118",
  "25:58", "25:63", "25:74", "28:24", "29:45", "31:17",
  "33:41-42", "33:56", "35:15", "38:29", "40:44", "40:60",
  "41:34", "42:19", "47:7", "47:24", "49:10", "49:13",
  "51:56", "52:48", "54:17", "55:60", "57:16", "59:10",
  "59:18", "61:2-3", "64:16", "67:2", "71:10-12", "73:8",
  "87:14-15", "93:3-5", "94:7-8", "99:7-8",
];
