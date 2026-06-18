import AVFoundation
import SwiftUI

/// Loops the pending clip full-screen (aspect fill) — matches live camera framing.
struct PendingClipPlayer: View {
    let url: URL

    var body: some View {
        ClipFillPlayerRepresentable(url: url)
            .ignoresSafeArea()
    }
}

private struct ClipFillPlayerRepresentable: UIViewRepresentable {
    let url: URL

    func makeUIView(context: Context) -> ClipFillPlayerView {
        let view = ClipFillPlayerView()
        view.configure(url: url)
        return view
    }

    func updateUIView(_ uiView: ClipFillPlayerView, context: Context) {
        uiView.configure(url: url)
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

    override init(frame: CGRect) {
        super.init(frame: frame)
        backgroundColor = .black
        playerLayer.videoGravity = .resizeAspectFill
        layer.addSublayer(playerLayer)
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
            player?.play()
            return
        }
        stop()
        currentURL = url

        RecordCameraRecorder.prepareClipPlayback()

        let item = AVPlayerItem(url: url)
        let queue = AVQueuePlayer()
        queue.isMuted = false
        queue.volume = 1
        looper = AVPlayerLooper(player: queue, templateItem: item)
        player = queue
        playerLayer.player = queue
        queue.play()
    }

    func stop() {
        player?.pause()
        looper?.disableLooping()
        looper = nil
        player = nil
        playerLayer.player = nil
        currentURL = nil
    }
}
