import AVFoundation

/// Turns the raw samples of a recording (16 kHz, mono, 16-bit) into a sound
/// file the app can play: AAC, about a quarter of a megabyte a minute.
///
/// The samples are read in pieces, so a long session never sits in memory.
/// Call it off the main queue.
enum RecitationSound {
    enum Failure: Error { case noBuffer }

    private static let rate = 16_000
    private static let bytesPerSample = 2
    private static let bitRate = 32_000
    private static let chunk = 32_768

    static func durationMs(_ pcm: URL) -> Int {
        let bytes = (try? FileManager.default.attributesOfItem(atPath: pcm.path)[.size] as? Int) ?? 0
        return bytes / bytesPerSample * 1_000 / rate
    }

    /// `<id>.m4a` in `folder`. The samples are deleted once it is made.
    static func make(_ pcm: URL, in folder: URL, id: String) throws -> URL {
        let sound = folder.appendingPathComponent("\(id).m4a")
        do {
            try encode(pcm, to: sound)
        } catch {
            try? FileManager.default.removeItem(at: sound)
            throw error
        }
        try? FileManager.default.removeItem(at: pcm)
        return sound
    }

    /// The file is complete once `AVAudioFile` is gone, so it lives only in here.
    private static func encode(_ pcm: URL, to sound: URL) throws {
        let samples = try FileHandle(forReadingFrom: pcm)
        defer { try? samples.close() }
        let file = try AVAudioFile(
            forWriting: sound,
            settings: [
                AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: rate,
                AVNumberOfChannelsKey: 1, AVEncoderBitRateKey: bitRate,
            ],
            commonFormat: .pcmFormatInt16, interleaved: true)
        while try autoreleasepool(invoking: { try copyChunk(from: samples, to: file) }) {}
    }

    /// False once there is nothing left.
    private static func copyChunk(from samples: FileHandle, to file: AVAudioFile) throws -> Bool {
        guard let data = try samples.read(upToCount: chunk * bytesPerSample) else { return false }
        let count = data.count / bytesPerSample
        if count == 0 { return false }
        guard let buffer = AVAudioPCMBuffer(pcmFormat: file.processingFormat, frameCapacity: AVAudioFrameCount(count)),
              let channel = buffer.int16ChannelData?[0]
        else { throw Failure.noBuffer }
        // The recording is little-endian, as every iPhone is.
        UnsafeMutableRawBufferPointer(start: channel, count: count * bytesPerSample)
            .copyBytes(from: data.prefix(count * bytesPerSample))
        buffer.frameLength = AVAudioFrameCount(count)
        try file.write(from: buffer)
        return true
    }
}
