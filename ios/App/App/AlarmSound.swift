import AVFoundation

/// The sound alarms ring with: one the user picked, kept in Library/Sounds
/// where iOS looks for it, or the default.
enum AlarmSound {
    /// The default on iPhones without AlarmKit, where the system's own
    /// notification sound is one short note.
    static let bundled = "prayer-alarm.wav"

    private static let prefix = "alarm-"
    /// iOS plays its own sound in place of one longer than 30 seconds.
    private static let maxSeconds = 29.5

    private static var folder: URL {
        FileManager.default.urls(for: .libraryDirectory, in: .userDomainMask)[0].appendingPathComponent("Sounds")
    }

    /// [file] if it is still there.
    static func exists(_ file: String?) -> String? {
        file.flatMap { FileManager.default.fileExists(atPath: folder.appendingPathComponent($0).path) ? $0 : nil }
    }

    /// Copies the start of any audio file iOS can read into a form it will
    /// ring with, and returns the copy's name. A new name each time, so the
    /// alarms booked with the old sound are seen to have changed.
    static func importing(_ source: URL) throws -> String {
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let input = try AVAudioFile(forReading: source)
        let format = input.processingFormat
        let name = "\(prefix)\(Int(Date().timeIntervalSince1970)).caf"
        let output = try AVAudioFile(
            forWriting: folder.appendingPathComponent(name),
            settings: [
                AVFormatIDKey: kAudioFormatLinearPCM,
                AVSampleRateKey: format.sampleRate,
                AVNumberOfChannelsKey: format.channelCount,
                AVLinearPCMBitDepthKey: 16,
                AVLinearPCMIsFloatKey: false,
                AVLinearPCMIsBigEndianKey: false,
            ],
            commonFormat: format.commonFormat,
            interleaved: format.isInterleaved
        )
        let chunk: AVAudioFrameCount = 65_536
        guard let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: chunk) else {
            throw CocoaError(.fileReadUnknown)
        }
        var left = min(AVAudioFramePosition(maxSeconds * format.sampleRate), input.length)
        while left > 0 {
            try input.read(into: buffer, frameCount: AVAudioFrameCount(min(left, AVAudioFramePosition(chunk))))
            guard buffer.frameLength > 0 else { break }
            try output.write(from: buffer)
            left -= AVAudioFramePosition(buffer.frameLength)
        }
        return name
    }

    static func removeUnused(keeping used: String?) {
        let files = (try? FileManager.default.contentsOfDirectory(atPath: folder.path)) ?? []
        for file in files where file.hasPrefix(prefix) && file != used {
            try? FileManager.default.removeItem(at: folder.appendingPathComponent(file))
        }
    }
}
