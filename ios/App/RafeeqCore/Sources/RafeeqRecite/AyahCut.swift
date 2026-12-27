/// When to have the engine end its take at an ayah's end, so that the ayah's
/// madd, ghunnah and qalqalah verdicts, which come with finals only, do not
/// wait for the reciter to pause. The rule of the SDK's own TasmeeChecker. One
/// per graded session. The twin of Android's AyahCut.kt.
struct AyahCut {
    /// Partials are graded from the last final, so the same ayah is reached many times.
    private var last = 0

    /// The reciter is on the session's `ayah` (its index). Once per ayah, and
    /// never when it has `begun`: the cut could then fall inside a word.
    mutating func isDue(ayah: Int, begun: Bool) -> Bool {
        if begun || ayah <= last { return false }
        last = ayah
        return true
    }
}
