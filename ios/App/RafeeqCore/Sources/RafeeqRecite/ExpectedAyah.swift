/// Tells Tasmee's engine which ayah is being recited, once per change. One per
/// run, so the first value is always told. The twin of Android's ExpectedAyah.kt.
final class ExpectedAyah {
    private let tell: (_ surah: Int, _ ayah: Int) -> Void
    private var told: (surah: Int, ayah: Int)?

    init(tell: @escaping (_ surah: Int, _ ayah: Int) -> Void) {
        self.tell = tell
    }

    func at(_ surah: Int, _ ayah: Int) {
        if let told, told == (surah, ayah) { return }
        told = (surah, ayah)
        tell(surah, ayah)
    }

    /// The place is not known: surah 0 is the engine's "expect nothing".
    func unknown() { at(0, 0) }
}
