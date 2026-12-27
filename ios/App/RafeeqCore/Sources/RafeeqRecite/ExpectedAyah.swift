/// Tells Tasmee's engine which ayah is being recited, once per change. One per
/// run, so the first value is always told. The twin of Android's ExpectedAyah.kt.
///
/// The engine reads the whole open take again against what it is told, and may
/// correct letters at its start. When the reciter was lost inside a take, that
/// start has to be cut from it later, so nothing is expected again until the
/// take has ended.
final class ExpectedAyah {
    private typealias Place = (surah: Int, ayah: Int)

    /// Surah 0 is the engine's "expect nothing".
    private static let nothing: Place = (0, 0)

    private let tell: (_ surah: Int, _ ayah: Int) -> Void
    private var current = ExpectedAyah.nothing
    private var told: Place?
    private var held = false

    init(tell: @escaping (_ surah: Int, _ ayah: Int) -> Void) {
        self.tell = tell
    }

    func at(_ surah: Int, _ ayah: Int) { expect((surah, ayah)) }

    /// The place is not known.
    func unknown() { expect(Self.nothing) }

    /// The reciter was lost inside a take.
    func lost() {
        unknown()
        held = true
    }

    /// The take's final has been graded.
    func takeEnded() {
        held = false
        expect(current)
    }

    private func expect(_ place: Place) {
        current = place
        if held { return }
        if let told, told == place { return }
        told = place
        tell(place.surah, place.ayah)
    }
}
