import AVFoundation
import CoreMedia
import SwiftUI

// MARK: – Global player coordinator

/// Ensures only one `ClipFillPlayerView` plays audio at a time.
/// All instances register themselves; starting playback on any one pauses the rest.
final class PlayerCoordinator {
    static let shared = PlayerCoordinator()
    private var players: NSHashTable<ClipFillPlayerView> = .weakObjects()
    private init() {}

    func register(_ view: ClipFillPlayerView) {
        players.add(view)
    }

    func unregister(_ view: ClipFillPlayerView) {
        players.remove(view)
    }

    /// Pause every registered player except `activeView`.
    func pauseAllExcept(_ activeView: ClipFillPlayerView) {
        for view in players.allObjects where view !== activeView {
            view.pauseForCoordinator()
        }
    }

    /// Pause all clip playback (e.g. before TTS so learners hear pronunciation clearly).
    func pauseAll() {
        for view in players.allObjects {
            view.pauseForCoordinator()
        }
    }
}

// MARK: – Views

/// Loops the pending clip full-screen (aspect fill) — matches live camera framing.
struct PendingClipPlayer: View {
    let url: URL

    var body: some View {
        ClipFillPlayerRepresentable(url: url)
            .ignoresSafeArea()
    }
}

struct ClipFillPlayerRepresentable: UIViewRepresentable {
    let url: URL
    /// External play/pause control. Defaults to playing. Changes trigger pause/resume.
    var isPlaying: Bool = true

    func makeUIView(context: Context) -> ClipFillPlayerView {
        let view = ClipFillPlayerView()
        view.configure(url: url)
        return view
    }

    func updateUIView(_ uiView: ClipFillPlayerView, context: Context) {
        uiView.configure(url: url)
        uiView.setPlaying(isPlaying)
    }

    static func dismantleUIView(_ uiView: ClipFillPlayerView, coordinator: ()) {
        uiView.stop()
    }
}

/// AVPlayerLayer with resizeAspectFill — same feel as the live camera preview.
final class ClipFillPlayerView: UIView {
    private let playerLayer = AVPlayerLayer()
    private var player: AVQueuePlayer?
    private var looper: AVPlayerLooper?
    private(set) var currentURL: URL?
    private var externalIsPlaying: Bool = true

    override init(frame: CGRect) {
        super.init(frame: frame)
        backgroundColor = .black
        playerLayer.videoGravity = .resizeAspectFill
        layer.addSublayer(playerLayer)
        PlayerCoordinator.shared.register(self)
    }

    deinit {
        PlayerCoordinator.shared.unregister(self)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        playerLayer.frame = bounds
    }

    func configure(url: URL) {
        guard currentURL != url else {
            if externalIsPlaying {
                PlayerCoordinator.shared.pauseAllExcept(self)
                player?.play()
            }
            return
        }
        stop()
        currentURL = url

        RecordCameraRecorder.prepareClipPlayback()

        Task { @MainActor in
            let asset = AVURLAsset(url: url)
            let item = AVPlayerItem(asset: asset)

            // Build a video composition that applies the track's preferredTransform
            // so the portrait orientation is always honoured in playback — matching
            // the live camera preview exactly.
            if let composition = await Self.portraitComposition(for: asset) {
                item.videoComposition = composition
            }

            let queue = AVQueuePlayer()
            queue.isMuted = false
            queue.volume = 1
            self.looper = AVPlayerLooper(player: queue, templateItem: item)
            self.player = queue
            self.playerLayer.player = queue
            if self.externalIsPlaying {
                PlayerCoordinator.shared.pauseAllExcept(self)
                queue.play()
            }
        }
    }

    func setPlaying(_ playing: Bool) {
        externalIsPlaying = playing
        if playing {
            PlayerCoordinator.shared.pauseAllExcept(self)
            player?.play()
        } else {
            player?.pause()
        }
    }

    /// Called by `PlayerCoordinator` only — does not update `externalIsPlaying`
    /// so the user's explicit play/pause intent is preserved.
    func pauseForCoordinator() {
        player?.pause()
    }

    func stop() {
        player?.pause()
        looper?.disableLooping()
        looper = nil
        player = nil
        playerLayer.player = nil
        currentURL = nil
    }

    // MARK: – Portrait composition

    private static func portraitComposition(for asset: AVURLAsset) async -> AVVideoComposition? {
        guard let track = try? await asset.loadTracks(withMediaType: .video).first else {
            return nil
        }

        guard
            let naturalSize = try? await track.load(.naturalSize),
            let transform = try? await track.load(.preferredTransform),
            let frameRate = try? await track.load(.nominalFrameRate),
            let duration = try? await asset.load(.duration)
        else { return nil }

        // Derive the display size after applying the stored rotation transform.
        let displayed = naturalSize.applying(transform)
        let renderW = abs(displayed.width)
        let renderH = abs(displayed.height)
        guard renderW > 0, renderH > 0 else { return nil }

        let fps = max(Int32(frameRate), 1)

        let comp = AVMutableVideoComposition()
        comp.renderSize = CGSize(width: renderW, height: renderH)
        comp.frameDuration = CMTimeMake(value: 1, timescale: fps)

        let instruction = AVMutableVideoCompositionInstruction()
        instruction.timeRange = CMTimeRange(start: .zero, duration: duration)

        let layerInstruction = AVMutableVideoCompositionLayerInstruction(assetTrack: track)
        layerInstruction.setTransform(transform, at: .zero)
        instruction.layerInstructions = [layerInstruction]
        comp.instructions = [instruction]

        return comp
    }
}
