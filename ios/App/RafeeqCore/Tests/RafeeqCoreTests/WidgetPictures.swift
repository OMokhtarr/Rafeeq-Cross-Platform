import RafeeqCore
import SwiftUI
import XCTest
@testable import RafeeqWidgetUI

/// Draws every widget at its iPhone size, in both themes and languages, into
/// WIDGET_PICTURES. There is no Mac to preview them on, so CI keeps the
/// pictures as an artifact. Does nothing unless the variable is set.
final class WidgetPictures: XCTestCase {
    @available(macOS 13, *)
    @MainActor
    func testDraw() throws {
        guard let out = ProcessInfo.processInfo.environment["WIDGET_PICTURES"] else { throw XCTSkip("no folder given") }
        let folder = URL(fileURLWithPath: out)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)

        let name = "rafeeq.pictures"
        let defaults = UserDefaults(suiteName: name)!
        defaults.removePersistentDomain(forName: name)
        let store = WidgetStore(defaults: defaults)
        let settings = cairoSettings
        let now = settings.times(on: Date())[.asr]!.addingTimeInterval(-47 * 60)
        _ = store.saveTracker(json: #"{"day":"\#(Day(now).key)","done":["fajr"]}"#)
        let hifz = HifzSnapshot(json: #"{"streak":12,"lastActive":"\#(Day(now).adding(-1).key)","hasPlan":true,"next":{"from":102,"to":104},"lastPage":77}"#)
        let verses = DailyVerse.load(try Data(contentsOf: repo.appendingPathComponent("android/app/src/main/assets/daily_verses.json")))
        let long = verses.max { $0.text.count < $1.text.count }!

        let small = CGSize(width: 158, height: 158)
        let medium = CGSize(width: 338, height: 158)
        let large = CGSize(width: 338, height: 354)

        for (tag, look) in [("night-ar", Look(night: true, arabic: true)), ("day-en", Look(night: false, arabic: false))] {
            let tracker = TrackerWidgetView(look: look, settings: settings, store: store, now: now) { _, view in view }
            let pictures: [(String, CGSize, AnyView)] = [
                ("prayer-small", small, AnyView(PrayerWidgetView(look: look, settings: settings, now: now, size: .small))),
                ("prayer-medium", medium, AnyView(PrayerWidgetView(look: look, settings: settings, now: now, size: .medium))),
                ("prayer-large", large, AnyView(PrayerWidgetView(look: look, settings: settings, now: now, size: .large))),
                ("prayer-none", small, AnyView(PrayerWidgetView(look: look, settings: nil, now: now, size: .small))),
                ("verse", medium, AnyView(VerseWidgetView(look: look, verse: verses.first { $0.surah == 13 && $0.from == 28 }))),
                ("verse-long", medium, AnyView(VerseWidgetView(look: look, verse: long))),
                ("hifz-small", small, AnyView(HifzWidgetView(look: look, snapshot: hifz, today: Day(now), wide: false))),
                ("hifz-medium", medium, AnyView(HifzWidgetView(look: look, snapshot: hifz, today: Day(now), wide: true))),
                ("azkar", small, AnyView(AzkarWidgetView(look: look, azkar: DailyRules.azkar(now: now, settings: settings), use24Hour: false))),
                ("tracker", medium, AnyView(tracker)),
            ]
            for (file, size, view) in pictures {
                let renderer = ImageRenderer(content: view.padding(16).frame(width: size.width, height: size.height)
                    .background(look.background)
                    .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                    .padding(8)
                    .background(Color.gray))
                renderer.scale = 2
                let image = try XCTUnwrap(renderer.cgImage)
                let png = try XCTUnwrap(NSBitmapImageRep(cgImage: image).representation(using: .png, properties: [:]))
                try png.write(to: folder.appendingPathComponent("\(file)-\(tag).png"))
            }
        }
    }
}
