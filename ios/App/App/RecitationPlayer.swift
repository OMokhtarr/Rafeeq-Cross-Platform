import AVFoundation
import RafeeqCore

/// Plays one verse at a time with AVPlayer, and the silence the listener
/// chose after it. The silence is a real, silent file: iOS suspends an app in
/// the background as soon as it stops playing.
@MainActor
final class RecitationPlayer: RecitationOutput {
    weak var session: RecitationSession?

    private enum Kind { case intro, verse, silence }

    private var player = AVPlayer()
    private var ticker: Any?
    private var statusWatch: NSKeyValueObservation?
    /// Nil once what was loaded has ended or failed.
    private var kind: Kind?
    private var source: URL?
    /// The length of the verse whose silence is playing.
    private var verseMs = 0
    /// Where to start once the item can be moved.
    private var startMs: Int?
    private var hasSound = false

    /// What was asked for. AVPlayer itself also stops between two verses and
    /// while it loads, which nobody should see as a pause.
    private(set) var isPlaying = false {
        didSet { if isPlaying != oldValue { session?.playingChanged() } }
    }

    var isLoaded: Bool { kind != nil }
    var isSilent: Bool { kind == .silence }

    var positionMs: Int {
        switch kind {
        case .verse: return startMs ?? milliseconds(player.currentTime())
        case .silence: return verseMs
        case .intro, nil: return 0
        }
    }

    var speed = 1.0 {
        didSet { if isPlaying, isLoaded { player.rate = Float(speed) } }
    }

    /// Seconds of silence after every verse; -1 is as long as the verse.
    var gap: Double {
        get { UserDefaults.standard.double(forKey: "recitation_gap") }
        set { UserDefaults.standard.set(newValue, forKey: "recitation_gap") }
    }

    init() {
        follow(player)
        for name in [Notification.Name.AVPlayerItemDidPlayToEndTime, .AVPlayerItemFailedToPlayToEndTime] {
            NotificationCenter.default.addObserver(forName: name, object: nil, queue: .main) { [weak self] note in
                let item = note.object as? AVPlayerItem
                MainActor.assumeIsolated {
                    guard let self, let item, item === self.player.currentItem else { return }
                    if name == .AVPlayerItemDidPlayToEndTime { self.ended() } else { self.fail() }
                }
            }
        }
    }

    func load(_ source: URL, fromMs: Int, playing: Bool) {
        self.source = source
        begin(.verse, source, fromMs: fromMs, playing: playing)
    }

    func loadIntro(_ source: URL) { begin(.intro, source, playing: true) }

    func play() {
        guard isLoaded else { return }
        isPlaying = startSound()
    }

    func pause() {
        player.pause()
        isPlaying = false
    }

    func stop() {
        kind = nil
        player.pause()
        player.replaceCurrentItem(with: nil)
        isPlaying = false
        // Lets a podcast or music that this interrupted come back.
        // Unless recite mode has taken the sound over: that would close its microphone.
        let audio = AVAudioSession.sharedInstance()
        if hasSound, audio.category == .playback {
            try? audio.setActive(false, options: .notifyOthersOnDeactivation)
        }
        hasSound = false
    }

    func seek(toMs position: Int) {
        switch kind {
        case .verse where player.currentItem?.status == .readyToPlay: move(to: position)
        case .verse: startMs = position
        // The verse itself is no longer loaded.
        case .silence: if let source { begin(.verse, source, fromMs: position, playing: isPlaying) }
        case .intro, nil: break
        }
    }

    /// iOS gave the sound to a call or another app.
    func lostSound() { hasSound = false }

    /// iOS restarted its audio service, after which an old player stays mute.
    func rebuild() {
        if let ticker { player.removeTimeObserver(ticker) }
        player = AVPlayer()
        follow(player)
        hasSound = false
        if isLoaded { fail() }
    }

    // MARK: -

    private func begin(_ newKind: Kind, _ url: URL, fromMs: Int = 0, playing: Bool) {
        // Saved files are read through once, so their length and seeks are exact.
        let asset = AVURLAsset(url: url, options: [AVURLAssetPreferPreciseDurationAndTimingKey: url.isFileURL])
        let item = AVPlayerItem(asset: asset)
        item.audioTimePitchAlgorithm = .timeDomain
        kind = newKind
        startMs = fromMs > 0 ? fromMs : nil
        statusWatch = item.observe(\.status) { [weak self] item, _ in
            DispatchQueue.main.async {
                MainActor.assumeIsolated { self?.statusChanged(of: item) }
            }
        }
        player.replaceCurrentItem(with: item)
        if playing { isPlaying = startSound() } else { pause() }
    }

    private func startSound() -> Bool {
        let audio = AVAudioSession.sharedInstance()
        do {
            // Recite mode's microphone changes the category. Spoken audio
            // pauses for a spoken prompt, such as directions, instead of
            // being talked over.
            if !hasSound || audio.category != .playback {
                try audio.setCategory(.playback, mode: .spokenAudio)
                try audio.setActive(true)
                hasSound = true
            }
        } catch {
            player.pause()
            return false
        }
        player.rate = Float(speed)
        return true
    }

    private func statusChanged(of item: AVPlayerItem) {
        guard item === player.currentItem else { return }
        if item.status == .failed { return fail() }
        if item.status == .readyToPlay, let startMs {
            self.startMs = nil
            move(to: startMs)
        }
    }

    private func move(to position: Int) {
        player.seek(
            to: CMTime(value: CMTimeValue(position), timescale: 1000), toleranceBefore: .zero, toleranceAfter: .zero)
    }

    private func ended() {
        switch kind {
        case .intro:
            kind = nil
            session?.introEnded()
        case .verse:
            verseMs = milliseconds(player.currentItem?.duration ?? .zero)
            // Silence plays at the listener's speed too, so a number of
            // seconds is stretched to last that long, while a verse's length
            // already takes as long as the verse did.
            let silenceMs = gap < 0 ? verseMs : Int(gap * 1000 * speed)
            guard silenceMs > 0, let file = Silence.file(lastingMs: silenceMs) else { return verseOver() }
            begin(.silence, file, playing: true)
            session?.silenceBegan()
        case .silence: verseOver()
        case nil: break
        }
    }

    private func verseOver() {
        kind = nil
        session?.verseEnded()
    }

    private func fail() {
        guard let failed = kind else { return }
        if failed == .silence { return verseOver() }
        kind = nil
        if failed == .verse { isPlaying = false }
        session?.failed()
    }

    private func follow(_ player: AVPlayer) {
        ticker = player.addPeriodicTimeObserver(
            forInterval: CMTime(value: 1, timescale: 1), queue: .main
        ) { [weak self] _ in
            MainActor.assumeIsolated {
                guard let self, self.isPlaying, self.kind == .verse, self.startMs == nil,
                      let item = self.player.currentItem, item.status == .readyToPlay else { return }
                self.session?.ticked(lengthMs: self.milliseconds(item.duration))
            }
        }
    }

    private func milliseconds(_ time: CMTime) -> Int {
        time.isNumeric ? max(0, Int(time.seconds * 1000)) : 0
    }
}

/// Silent sound files of a given length.
private enum Silence {
    private static let rate = 8000

    static func file(lastingMs ms: Int) -> URL? {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent("silence", isDirectory: true)
        let file = folder.appendingPathComponent("\(ms).wav")
        if FileManager.default.fileExists(atPath: file.path) { return file }
        // Silences as long as their verse each have their own length.
        try? FileManager.default.removeItem(at: folder)
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)

        let bytes = max(1, ms * rate / 1000) * 2
        var wav = Data("RIFF".utf8)
        func add<T: FixedWidthInteger>(_ value: T) {
            withUnsafeBytes(of: value.littleEndian) { wav.append(contentsOf: $0) }
        }
        add(UInt32(36 + bytes))
        wav.append(Data("WAVEfmt ".utf8))
        add(UInt32(16))
        add(UInt16(1)) // PCM
        add(UInt16(1)) // one channel
        add(UInt32(rate))
        add(UInt32(rate * 2))
        add(UInt16(2))
        add(UInt16(16))
        wav.append(Data("data".utf8))
        add(UInt32(bytes))
        wav.append(Data(count: bytes))
        do {
            try wav.write(to: file)
            return file
        } catch {
            return nil
        }
    }
}
