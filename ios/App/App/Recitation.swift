import AVFoundation
import MediaPlayer
import RafeeqCore
import UIKit

/// Everything that plays the Quran, for as long as the app runs. It doesn't
/// belong to the web view: the car can open the app without one.
@MainActor
final class Recitation {
    static let shared = Recitation()

    let player: RecitationPlayer
    let session: RecitationSession
    /// The car's buttons follow the card.
    var onCard: @MainActor () -> Void = {}

    /// The alarms keep the app's language here.
    private let language: AlarmStore
    private lazy var artwork: MPMediaItemArtwork? = {
        guard let file = Bundle.main.url(forResource: "rafeeq", withExtension: "png", subdirectory: "public/images"),
              let image = UIImage(contentsOfFile: file.path) else { return nil }
        return Self.artwork(image)
    }()

    /// Apart, because iOS asks for the image on a thread of its own.
    private nonisolated static func artwork(_ image: UIImage) -> MPMediaItemArtwork {
        MPMediaItemArtwork(boundsSize: image.size) { _ in image }
    }

    var isArabic: Bool { language.arabic }

    private init() {
        let player = RecitationPlayer()
        let language = AlarmStore()
        self.player = player
        self.language = language
        session = RecitationSession(
            output: player, library: RecitationFiles(), isArabic: { language.arabic },
            schedule: { seconds, work in
                let timer = Timer(timeInterval: seconds, repeats: false) { _ in MainActor.assumeIsolated { work() } }
                RunLoop.main.add(timer, forMode: .common)
                return { timer.invalidate() }
            })
        player.session = session
        session.onChange = { [weak self] card in self?.show(card) }
        takeCommands()
        followSound()
    }

    // MARK: - Lock screen

    private func show(_ card: RecitationCard?) {
        MPNowPlayingInfoCenter.default().nowPlayingInfo = card.map(info)
        onCard()
    }

    private func info(_ card: RecitationCard) -> [String: Any] {
        var info: [String: Any] = [
            MPNowPlayingInfoPropertyMediaType: MPNowPlayingInfoMediaType.audio.rawValue,
            MPMediaItemPropertyTitle: card.title,
            // The page number, never its text: it is also read while driving.
            MPMediaItemPropertyArtist: isArabic ? "صفحة \(card.page)" : "Page \(card.page)",
            MPMediaItemPropertyAlbumTitle: card.reciter,
            MPMediaItemPropertyPlaybackDuration: Double(card.totalMs) / 1000,
            MPNowPlayingInfoPropertyElapsedPlaybackTime: Double(card.positionMs) / 1000,
            // Just above nothing holds the bar still without showing a pause.
            MPNowPlayingInfoPropertyPlaybackRate: card.isPlaying ? max(card.speed, 0.0001) : 0,
        ]
        info[MPMediaItemPropertyArtwork] = artwork
        return info
    }

    private func takeCommands() {
        let center = MPRemoteCommandCenter.shared()
        let session = session
        func on(_ command: MPRemoteCommand, _ action: @escaping @MainActor (MPRemoteCommandEvent) -> Void) {
            command.isEnabled = true
            command.addTarget { event in
                DispatchQueue.main.async { MainActor.assumeIsolated { action(event) } }
                return .success
            }
        }
        on(center.playCommand) { _ in session.userPlay() }
        on(center.pauseCommand) { _ in session.userPause() }
        on(center.stopCommand) { _ in session.userPause() }
        on(center.togglePlayPauseCommand) { [weak self] _ in
            if self?.player.isPlaying == true { session.userPause() } else { session.userPlay() }
        }
        on(center.nextTrackCommand) { _ in session.skip(by: 1) }
        on(center.previousTrackCommand) { _ in session.skip(by: -1) }
        on(center.changePlaybackPositionCommand) { event in
            guard let event = event as? MPChangePlaybackPositionCommandEvent else { return }
            session.seek(toBarMs: Int(event.positionTime * 1000))
        }
        center.changePlaybackRateCommand.supportedPlaybackRates = RecitationSession.speeds.map(NSNumber.init(value:))
        on(center.changePlaybackRateCommand) { event in
            guard let event = event as? MPChangePlaybackRateCommandEvent else { return }
            session.userSetSpeed(Double(event.playbackRate))
        }
    }

    // MARK: - Calls, headphones

    private func followSound() {
        on(AVAudioSession.interruptionNotification) { recitation, info in
            let type = (info[AVAudioSessionInterruptionTypeKey] as? UInt)
                .flatMap { AVAudioSession.InterruptionType(rawValue: $0) }
            if type == .began {
                recitation.player.lostSound()
                recitation.session.interrupted()
            } else if type == .ended {
                let options = AVAudioSession.InterruptionOptions(
                    rawValue: info[AVAudioSessionInterruptionOptionKey] as? UInt ?? 0)
                recitation.session.interruptionEnded(mayResume: options.contains(.shouldResume))
            }
        }
        on(AVAudioSession.routeChangeNotification) { recitation, info in
            let reason = (info[AVAudioSessionRouteChangeReasonKey] as? UInt)
                .flatMap { AVAudioSession.RouteChangeReason(rawValue: $0) }
            // Headphones pulled out must not turn into the phone's speaker.
            if reason == .oldDeviceUnavailable, recitation.player.isPlaying { recitation.session.userPause() }
        }
        on(AVAudioSession.mediaServicesWereResetNotification) { recitation, _ in recitation.player.rebuild() }
    }

    private func on(_ name: Notification.Name, _ action: @escaping @MainActor (Recitation, [AnyHashable: Any]) -> Void) {
        NotificationCenter.default.addObserver(forName: name, object: nil, queue: .main) { [weak self] note in
            let info = note.userInfo ?? [:]
            MainActor.assumeIsolated {
                if let self { action(self, info) }
            }
        }
    }
}
