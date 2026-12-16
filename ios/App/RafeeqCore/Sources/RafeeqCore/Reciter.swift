import Foundation

/// A reciter whose verses can be played without the web code: the audio hosts
/// are public and their addresses follow from the verse. The same reciters,
/// folders and names as Android (RafeeqAudioUrls.kt, PlaybackContext.tsx).
public struct Reciter: Equatable, Sendable {
    /// The recitation's number, which the app and its saved files use.
    public let id: String
    /// Both languages in one line, as Android Auto shows it.
    public let name: String
    /// What else the web code or an old setting may call this reciter.
    let aliases: [String]
    /// Holds SSSAAA where the verse goes.
    let address: String
    /// Offered in the car's list.
    public let inCar: Bool

    /// What the car starts with when nothing has been played yet.
    public static let standard = named("9")!

    public static func named(_ name: String) -> Reciter? {
        all.first { $0.id == name || $0.aliases.contains(name) }
    }

    public func url(of verse: Verse) -> URL {
        let code = String(format: "%03d%03d", verse.sura, verse.aya)
        return URL(string: address.replacingOccurrences(of: "SSSAAA", with: code))!
    }

    /// Where the web code saves a verse (audio-file-cache.service.ts).
    public static func fileName(_ reciter: String, _ verse: Verse) -> String {
        let safe = String(reciter.map { $0.isASCII && ($0.isLetter || $0.isNumber) || "_-".contains($0) ? $0 : "_" })
        return "\(safe)_\(verse.sura)_\(verse.aya).mp3"
    }

    private init(
        _ id: String, _ name: String, _ aliases: [String], _ address: String, inCar: Bool = true
    ) {
        self.id = id
        self.name = name
        self.aliases = aliases
        self.address = address
        self.inCar = inCar
    }

    private static let host = "https://verses.quran.foundation"
    private static let mirror = "https://mirrors.quranicaudio.com/everyayah"

    /// In the order the car lists them.
    public static let all: [Reciter] = [
        Reciter("9", "المنشاوي (مرتل) — Al-Minshawi (Murattal)", ["minshawi-murattal"],
                "\(host)/Minshawi/Murattal/mp3/SSSAAA.mp3"),
        Reciter("8", "المنشاوي (مجود) — Al-Minshawi (Mujawwad)", ["minshawi", "minshawi-mujawwad"],
                "\(host)/Minshawi/Mujawwad/mp3/SSSAAA.mp3"),
        Reciter("2", "عبد الباسط (مرتل) — Abdul Basit (Murattal)", ["abdul_basit_murattal"],
                "\(host)/AbdulBaset/Murattal/mp3/SSSAAA.mp3"),
        Reciter("1", "عبد الباسط (مجود) — Abdul Basit (Mujawwad)", ["abdul_basit_mujawwad"],
                "\(host)/AbdulBaset/Mujawwad/mp3/SSSAAA.mp3"),
        Reciter("3", "السديس — As-Sudais", ["sudais"], "\(host)/Sudais/mp3/SSSAAA.mp3"),
        Reciter("4", "الشاطري — Al-Shatri", ["shatri"], "\(host)/Shatri/mp3/SSSAAA.mp3"),
        Reciter("5", "الرفاعي — Ar-Rifai", ["rifai"], "\(host)/Rifai/mp3/SSSAAA.mp3"),
        Reciter("6", "الحصري — Al-Husary", ["husary"], "\(mirror)/Husary_64kbps/SSSAAA.mp3"),
        Reciter("7", "العفاسي — Al-Afasy", ["alafasy", "afasy"], "\(host)/Alafasy/mp3/SSSAAA.mp3"),
        Reciter("10", "الشريم — Ash-Shuraym", [], "\(host)/Shuraym/mp3/SSSAAA.mp3", inCar: false),
        Reciter("11", "الطبلاوي — At-Tablawi", [], "\(mirror)/Mohammad_al_Tablaway_128kbps/SSSAAA.mp3", inCar: false),
        Reciter("12", "الحصري (معلم) — Al-Husary (Muallim)", [], "\(mirror)/Husary_Muallim_128kbps/SSSAAA.mp3",
                inCar: false),
    ]
}
