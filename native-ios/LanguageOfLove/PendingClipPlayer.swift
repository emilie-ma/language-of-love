import SwiftUI
import AVKit
import AVFoundation

/// Loops the pending clip so the user can review before Keep/Redo.
struct PendingClipPlayer: View {
    let url: URL
    @State private var player: AVQueuePlayer?
    @State private var looper: AVPlayerLooper?

    var body: some View {
        VideoPlayer(player: player)
            .ignoresSafeArea()
            .onAppear { startPlayback() }
            .onDisappear { stopPlayback() }
            .onChange(of: url) { _, _ in
                stopPlayback()
                startPlayback()
            }
    }

    private func startPlayback() {
        RecordCameraRecorder.prepareClipPlayback()

        let item = AVPlayerItem(url: url)
        let queue = AVQueuePlayer()
        queue.isMuted = false
        queue.volume = 1
        looper = AVPlayerLooper(player: queue, templateItem: item)
        player = queue
        queue.play()
    }

    private func stopPlayback() {
        player?.pause()
        looper?.disableLooping()
        looper = nil
        player = nil
    }
}
