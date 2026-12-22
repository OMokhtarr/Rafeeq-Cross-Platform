package com.rafeeq.quranquiz.recite

/** The sounds of TajweedFormer V4's vocabulary (its `tokens.txt`, 38 tokens), by id. */
object TajweedSounds {
    const val BLANK = 0
    const val WORD_BAR = 1
    private const val FIRST_CONSONANT = 2
    private const val NOON = 26
    private const val MEEM = 25
    /** The nasal of an ikhfa: a noon held at the place of the next consonant. */
    private const val IKHFA = 30
    /** The short vowels a, i, u, then the long ones in the same order. */
    private const val FIRST_VOWEL = 31
    private const val FIRST_LONG = 34
    private const val LAST_VOWEL = 36

    /** Ids 2..30: the 28 consonants, then the ikhfa nasal (written as the noon it comes from). */
    private const val LETTERS = "ءبتثجحخدذرزسشصضطظعغفقكلمنهوين"
    private const val LONG_LETTERS = "ايو"

    fun isConsonant(id: Int) = id in FIRST_CONSONANT..IKHFA
    fun isVowel(id: Int) = id in FIRST_VOWEL..LAST_VOWEL

    /** A word that could stand in a transcript: consonants and long vowels, no short vowels. */
    fun letters(ids: List<Int>): String = buildString {
        for (id in ids) {
            if (isConsonant(id)) append(LETTERS[id - FIRST_CONSONANT])
            else if (id in FIRST_LONG..LAST_VOWEL) append(LONG_LETTERS[id - FIRST_LONG])
        }
    }

    /** The cost of hearing [heard] where [expected] belongs. Vowels weigh little: the app marks words, not harakat. */
    fun swap(heard: Int, expected: Int): Int = when {
        heard == expected -> 0
        isVowel(heard) && isVowel(expected) -> if ((heard - FIRST_VOWEL) % 3 == (expected - FIRST_VOWEL) % 3) 1 else 2
        isVowel(heard) || isVowel(expected) -> 5
        nasal(heard) && nasal(expected) -> 1
        else -> 4
    }

    /** The cost of a sound that was left out, or that does not belong. */
    fun gap(id: Int): Int = if (isVowel(id)) 2 else 4

    private fun nasal(id: Int) = id == NOON || id == MEEM || id == IKHFA
}

/** One ayah's expected sounds: ids with the word bar between words, as the SDK's reference gives them. */
class TajweedAyah(val surah: Int, val ayah: Int, val units: IntArray)

/**
 * The expected sounds of the whole Qur'an, laid end to end, and a search for where a run of
 * heard sounds belongs in it. Pure: built from the reference data the model brings.
 */
class TajweedQuran(ayahs: List<TajweedAyah>) {

    /** Every sound in order, without word bars. */
    val sounds: IntArray
    /** The word each sound belongs to, counted from the start of the Qur'an. */
    val wordOf: IntArray
    /** Where each word's sounds begin; one more entry closes the last word. */
    val wordStart: IntArray
    private val wordSurah: IntArray
    private val wordAyah: IntArray
    private val wordIndex: IntArray
    private val firstWord = HashMap<Int, Int>()

    // Every run of GRAM sounds, by hash: the places of bucket b are places[bucket[b] until bucket[b + 1]].
    private val bucket = IntArray(BUCKETS + 1)
    private val places: IntArray

    init {
        val allSounds = IntArray(ayahs.sumOf { it.units.size })
        val allWords = IntArray(allSounds.size)
        val starts = ArrayList<Int>()
        val surahs = ArrayList<Int>()
        val numbers = ArrayList<Int>()
        val indexes = ArrayList<Int>()
        var n = 0
        for (a in ayahs) {
            firstWord[key(a.surah, a.ayah)] = starts.size
            var index = 0
            var open = false
            for (id in a.units) {
                if (id == TajweedSounds.WORD_BAR) {
                    index++
                    open = false
                    continue
                }
                if (!open) {
                    starts += n
                    surahs += a.surah
                    numbers += a.ayah
                    indexes += index
                    open = true
                }
                allSounds[n] = id
                allWords[n] = starts.size - 1
                n++
            }
        }
        starts += n
        sounds = allSounds.copyOf(n)
        wordOf = allWords.copyOf(n)
        wordStart = starts.toIntArray()
        wordSurah = surahs.toIntArray()
        wordAyah = numbers.toIntArray()
        wordIndex = indexes.toIntArray()

        val grams = maxOf(0, n - GRAM + 1)
        for (i in 0 until grams) bucket[hash(sounds, i) + 1]++
        for (b in 0 until BUCKETS) bucket[b + 1] += bucket[b]
        val next = bucket.copyOf()
        places = IntArray(grams)
        for (i in 0 until grams) places[next[hash(sounds, i)]++] = i
    }

    val wordCount: Int get() = wordSurah.size

    fun surahOf(word: Int) = wordSurah[word]
    fun ayahOf(word: Int) = wordAyah[word]
    /** The word's 0-based place in its ayah. */
    fun indexOf(word: Int) = wordIndex[word]

    /** The word at [index] of an ayah, or the ayah's last word when it is shorter; null for no such ayah. */
    fun wordAt(surah: Int, ayah: Int, index: Int): Int? {
        val first = firstWord[key(surah, ayah)] ?: return null
        var word = first
        while (word + 1 < wordCount && wordAyah[word + 1] == ayah && wordSurah[word + 1] == surah && wordIndex[word] < index) word++
        return word
    }

    /** Where the word before begins, when a word begins at the sound [at]; else -1. */
    fun wordBefore(at: Int): Int {
        val word = if (at < sounds.size) wordOf[at] else wordCount
        return if (word > 0 && wordStart[word] == at) wordStart[word - 1] else -1
    }

    /** Where heard sounds belong. [ambiguous]: the same sounds fit another place as well. */
    class Place(val word: Int, val heardFrom: Int, val ambiguous: Boolean)

    /**
     * The place of [heard] (sounds [from] until its end), or null when nothing fits. Among
     * places that fit alike, one near the word [near] wins.
     */
    fun locate(heard: IntArray, from: Int, near: Int? = null): Place? {
        val start = maxOf(from, heard.size - SEARCH_SOUNDS)
        val length = heard.size - start
        if (length < MIN_SOUNDS) return null
        val votes = HashMap<Int, Float>()
        for (i in start..heard.size - GRAM) {
            val h = hash(heard, i)
            val count = bucket[h + 1] - bucket[h]
            if (count == 0) continue
            val weight = 1f / (1f + count / COMMON)
            for (p in bucket[h] until bucket[h + 1]) {
                val place = places[p]
                if (!sameGram(heard, i, place)) continue
                // Neighbouring diagonals share a slot, and each votes for the next one too: a
                // sound missed or added in the middle moves the rest by one.
                val slot = Math.floorDiv(place - (i - start), SLOT)
                votes.merge(slot, weight, Float::plus)
                votes.merge(slot + 1, weight, Float::plus)
            }
        }
        if (votes.isEmpty()) return null
        val tail = heard.copyOfRange(start, heard.size)
        val fits = votes.entries.sortedByDescending { it.value }.take(CANDIDATES)
            .map { fit(tail, it.key * SLOT) }
            .sortedBy { it.cost }
        val best = fits.first()
        if (best.cost > length * MAX_COST) return null
        val alike = fits.filter { it.cost <= best.cost + length * MARGIN }.distinctBy { it.word }
            .let { all -> all.filter { a -> a === all.first() || kotlin.math.abs(a.word - all.first().word) > 2 } }
        val chosen = near?.let { n -> alike.filter { kotlin.math.abs(it.word - n) <= NEAR_WORDS }.minByOrNull { kotlin.math.abs(it.word - n) } }
        return Place((chosen ?: best).word, start + (chosen ?: best).skipped, ambiguous = chosen == null && alike.size > 1)
    }

    private class Fit(val word: Int, val skipped: Int, val cost: Int)

    /** How well [tail] fits around the sound [at]: it may begin and end anywhere there. */
    private fun fit(tail: IntArray, at: Int): Fit {
        val from = (at - SLOT * 2).coerceIn(0, sounds.size)
        val to = (at + tail.size + SLOT * 2).coerceIn(from, sounds.size)
        val path = TajweedPath.of(tail, sounds, from, to, skip = SKIP) { 0 }
        // A leading noise is not part of the place: begin at the first sound that fits.
        val i = path.at.indices.firstOrNull { path.at[it] >= 0 && sounds[path.at[it]] == tail[it] }
            ?: return Fit(0, 0, Int.MAX_VALUE)
        return Fit(wordOf[path.at[i]], i, path.cost)
    }

    private fun sameGram(heard: IntArray, i: Int, place: Int): Boolean {
        for (k in 0 until GRAM) if (heard[i + k] != sounds[place + k]) return false
        return true
    }

    private fun hash(a: IntArray, i: Int): Int {
        var h = 0
        for (k in 0 until GRAM) h = h * 41 + a[i + k]
        h *= -0x61c88647
        return h ushr (32 - BUCKET_BITS)
    }

    private fun key(surah: Int, ayah: Int) = surah * 1000 + ayah

    companion object {
        private const val GRAM = 5
        private const val BUCKET_BITS = 17
        private const val BUCKETS = 1 shl BUCKET_BITS
        private const val SLOT = 8
        private const val COMMON = 20f
        private const val CANDIDATES = 12
        /** The search uses at most this many of the last sounds heard, and needs at least [MIN_SOUNDS]. */
        const val SEARCH_SOUNDS = 64
        const val MIN_SOUNDS = 12
        /** The highest cost per sound of a place that fits, and how much worse another must be. */
        private const val MAX_COST = 0.7f
        private const val MARGIN = 0.25f
        /** What leaving out a sound before the place costs: a cough, or the end of the last place. */
        private const val SKIP = 1
        /** Places within this many words of the reader count as near. */
        private const val NEAR_WORDS = 60
    }
}

/**
 * The cheapest way to read heard sounds as a stretch of the expected ones. [at] gives, for each
 * heard sound, the expected sound it was read as, or -1 when it belongs to none. [end] is one
 * past the last expected sound reached.
 */
class TajweedPath private constructor(val at: IntArray, val start: Int, val end: Int, val cost: Int) {
    companion object {
        private const val NEVER = 1_000_000
        private const val WORD_SKIP = 6

        /**
         * Reads [heard] within [expected] ([from] until [to]). [begin] is the cost of beginning at
         * a sound, and [skip] that of each heard sound left out before it (null: as any extra sound).
         * [wordBefore] gives, for a sound that begins a word, where the word before it begins (else
         * -1): a word the reciter left out whole costs [WORD_SKIP], not all its sounds.
         */
        fun of(
            heard: IntArray,
            expected: IntArray,
            from: Int,
            to: Int,
            skip: Int? = null,
            wordBefore: ((Int) -> Int)? = null,
            begin: (Int) -> Int,
        ): TajweedPath {
            val n = heard.size
            val m = to - from
            val width = m + 1
            val cost = IntArray((n + 1) * width)
            // Per column, the column a left-out word comes from, or -1.
            val leap = IntArray(width) { j -> if (j == 0 || wordBefore == null) -1 else maxOf(-1, wordBefore(from + j) - from) }
            for (j in 0..m) {
                val skipped = if (j == 0) NEVER else cost[j - 1] + TajweedSounds.gap(expected[from + j - 1])
                cost[j] = minOf(begin(from + j), skipped)
            }
            for (i in 1..n) {
                val row = i * width
                val h = heard[i - 1]
                val extra = TajweedSounds.gap(h)
                cost[row] = if (skip != null) minOf(cost[row - width] + extra, i * skip + begin(from)) else cost[row - width] + extra
                for (j in 1..m) {
                    val e = expected[from + j - 1]
                    cost[row + j] = minOf(
                        cost[row - width + j - 1] + TajweedSounds.swap(h, e),
                        cost[row - width + j] + extra,
                        cost[row + j - 1] + TajweedSounds.gap(e),
                    )
                    if (leap[j] >= 0) cost[row + j] = minOf(cost[row + j], cost[row + leap[j]] + WORD_SKIP)
                    if (skip != null) cost[row + j] = minOf(cost[row + j], i * skip + begin(from + j))
                }
            }
            var j = 0
            for (k in 1..m) if (cost[n * width + k] < cost[n * width + j]) j = k
            val end = from + j
            val total = cost[n * width + j]
            val at = IntArray(n) { -1 }
            var i = n
            while (i > 0) {
                val here = cost[i * width + j]
                if (skip != null && here == i * skip + begin(from + j)) return TajweedPath(at, from + j, end, total)
                val h = heard[i - 1]
                if (j > 0 && here == cost[(i - 1) * width + j - 1] + TajweedSounds.swap(h, expected[from + j - 1])) {
                    i--
                    j--
                    at[i] = from + j
                } else if (here == cost[(i - 1) * width + j] + TajweedSounds.gap(h)) {
                    i--
                } else if (leap[j] >= 0 && here == cost[i * width + leap[j]] + WORD_SKIP) {
                    j = leap[j]
                } else {
                    j--
                }
            }
            while (j > 0 && cost[j] != begin(from + j)) j--
            return TajweedPath(at, from + j, end, total)
        }
    }
}
