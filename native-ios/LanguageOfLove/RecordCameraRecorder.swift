import AVFoundation
import SwiftUI
import UIKit

/// AVFoundation capture — session work stays on `sessionQueue`; UI state updates on main.
final class RecordCameraRecorder: NSObject, ObservableObject {
    @Published var isReady = false
    @Published var isRecording = false
    @Published var isConfiguring = false
    @Published var errorMessage: String?

    let session = AVCaptureSession()
    private let movieOutput = AVCaptureMovieFileOutput()
    private let sessionQueue = DispatchQueue(label: "lol.record.camera")
    private var completion: ((URL?, Int) -> Void)?
    private var recordStartedAt: Date?
    private var sessionConfigured = false

    func configureIfNeeded() async {
        guard !sessionConfigured, !isConfiguring else {
            await resumeSession()
            return
        }
        await runConfigure(forceReset: false)
    }

    func retryConfigure() async {
        await runConfigure(forceReset: true)
    }

    /// Stop the capture session. The caller is responsible for clearing `isReady` on the
    /// main actor *before* calling this, to prevent the async dispatch from racing with
    /// a concurrent `resumeSession()` that might have already set `isReady = true`.
    func pauseSession() {
        sessionQueue.async { [weak self] in
            guard let self, self.session.isRunning else { return }
            self.session.stopRunning()
        }
    }

    func resumeSession() async {
        guard sessionConfigured else { return }

        let running = await withCheckedContinuation { (continuation: CheckedContinuation<Bool, Never>) in
            sessionQueue.async { [weak self] in
                guard let self else {
                    continuation.resume(returning: false)
                    return
                }
                _ = self.prepareAudioSession()
                if !self.session.isRunning {
                    self.session.startRunning()
                    _ = self.waitUntilRunning(maxWait: 2)
                }
                continuation.resume(returning: self.session.isRunning)
            }
        }

        await MainActor.run {
            isReady = running
            if running { errorMessage = nil }
        }
    }

    private func runConfigure(forceReset: Bool) async {
        await MainActor.run {
            isConfiguring = true
            if forceReset {
                errorMessage = nil
                isReady = false
                sessionConfigured = false
            }
        }

        defer {
            Task { @MainActor in isConfiguring = false }
        }

        let status = AVCaptureDevice.authorizationStatus(for: .video)
        if status == .notDetermined {
            let granted = await AVCaptureDevice.requestAccess(for: .video)
            guard granted else {
                await setNotReady(message: "Allow camera access in Settings to record lessons.")
                return
            }
        } else if status == .denied || status == .restricted {
            await setNotReady(message: "Allow camera access in Settings to record lessons.")
            return
        }

        if AVCaptureDevice.authorizationStatus(for: .audio) == .notDetermined {
            _ = await AVCaptureDevice.requestAccess(for: .audio)
        }

        let audioDenied = AVCaptureDevice.authorizationStatus(for: .audio) == .denied
            || AVCaptureDevice.authorizationStatus(for: .audio) == .restricted

        let success = await withCheckedContinuation { (continuation: CheckedContinuation<Bool, Never>) in
            sessionQueue.async { [weak self] in
                guard let self else {
                    continuation.resume(returning: false)
                    return
                }
                if forceReset {
                    self.teardownSession()
                }
                _ = self.prepareAudioSession()
                let ok = self.setupSession(preferAudio: !audioDenied)
                continuation.resume(returning: ok)
            }
        }

        await MainActor.run {
            sessionConfigured = success
            isReady = success
            if success {
                errorMessage = nil
            } else if errorMessage == nil {
                errorMessage = cameraUnavailableMessage()
            }
        }
    }

    func startRecording(completion: @escaping (URL?, Int) -> Void) {
        guard !isRecording else { return }

        sessionQueue.async { [weak self] in
            guard let self else { return }

            guard self.session.isRunning else {
                DispatchQueue.main.async {
                    self.failRecording(message: "Camera is not running. Tap Try again.")
                }
                return
            }

            let url = FileManager.default.temporaryDirectory
                .appendingPathComponent(UUID().uuidString)
                .appendingPathExtension("mov")

            guard !self.movieOutput.isRecording else { return }

            DispatchQueue.main.async {
                self.completion = completion
                self.recordStartedAt = Date()
                self.errorMessage = nil
                self.isRecording = true
            }

            self.movieOutput.startRecording(to: url, recordingDelegate: self)
        }
    }

    func stopRecording() {
        sessionQueue.async { [weak self] in
            guard let self else { return }
            if self.movieOutput.isRecording {
                self.movieOutput.stopRecording()
            } else {
                DispatchQueue.main.async {
                    self.finishRecording(outputFileURL: nil, output: self.movieOutput, error: nil, forced: true)
                }
            }
        }
    }

    // MARK: - Session setup

    private func setupSession(preferAudio: Bool = true) -> Bool {
        teardownSession()

        var attempts: [(AVCaptureSession.Preset, Bool)] = []
        if preferAudio {
            attempts.append(contentsOf: [
                (.photo, true),
                (.hd1280x720, true),
                (.hd1920x1080, true),
                (.vga640x480, true),
                (.medium, true),
            ])
        }
        attempts.append(contentsOf: [
            (.photo, false),
            (.hd1280x720, false),
            (.vga640x480, false),
            (.medium, false),
        ])

        for (preset, withAudio) in attempts {
            guard configureInputs(includeAudio: withAudio, preset: preset) else { continue }
            session.startRunning()
            if waitUntilRunning(maxWait: 3) {
                return true
            }
            teardownSession()
        }

        DispatchQueue.main.async {
            self.errorMessage = self.cameraUnavailableMessage()
        }
        return false
    }

    private func configureInputs(includeAudio: Bool, preset: AVCaptureSession.Preset) -> Bool {
        session.beginConfiguration()
        session.sessionPreset = preset

        for input in session.inputs { session.removeInput(input) }
        for output in session.outputs { session.removeOutput(output) }

        guard let videoDevice = pickVideoDevice() else {
            session.commitConfiguration()
            return false
        }

        do {
            let videoInput = try AVCaptureDeviceInput(device: videoDevice)
            guard session.canAddInput(videoInput) else {
                session.commitConfiguration()
                return false
            }
            session.addInput(videoInput)
        } catch {
            session.commitConfiguration()
            return false
        }

        if includeAudio,
           let audioDevice = AVCaptureDevice.default(for: .audio) {
            do {
                let audioInput = try AVCaptureDeviceInput(device: audioDevice)
                if session.canAddInput(audioInput) {
                    session.addInput(audioInput)
                }
            } catch {
                // Fall back to video-only if the mic cannot be opened.
            }
        }

        guard session.canAddOutput(movieOutput) else {
            session.commitConfiguration()
            return false
        }

        session.addOutput(movieOutput)

        // Use the widest uncropped front-camera FOV (like the default Camera app)
        // and apply low-light boost when supported.
        if let device = session.inputs
            .compactMap({ $0 as? AVCaptureDeviceInput })
            .first(where: { $0.device.position == .front })?.device {
            do {
                try device.lockForConfiguration()
                if preset == .photo {
                    let candidates = device.formats.filter { fmt in
                        let dims = CMVideoFormatDescriptionGetDimensions(fmt.formatDescription)
                        let w = Int(dims.width)
                        let h = Int(dims.height)
                        guard w > 0, h > 0, w <= 1920 else { return false }
                        let ratio = Double(w) / Double(h)
                        let isFourThree = abs(ratio - (4.0 / 3.0)) < 0.08
                        let supports30 = fmt.videoSupportedFrameRateRanges.contains { $0.maxFrameRate >= 29.5 }
                        return isFourThree && supports30
                    }
                    if let widest = candidates.max(by: { lhs, rhs in
                        if abs(lhs.videoFieldOfView - rhs.videoFieldOfView) > 0.5 {
                            return lhs.videoFieldOfView < rhs.videoFieldOfView
                        }
                        let lDims = CMVideoFormatDescriptionGetDimensions(lhs.formatDescription)
                        let rDims = CMVideoFormatDescriptionGetDimensions(rhs.formatDescription)
                        return lDims.width < rDims.width
                    }) {
                        device.activeFormat = widest
                    }
                }
                device.videoZoomFactor = device.minAvailableVideoZoomFactor
                if device.isLowLightBoostSupported {
                    device.automaticallyEnablesLowLightBoostWhenAvailable = true
                }
                device.unlockForConfiguration()
            } catch {
                // non-critical
            }
        }

        session.commitConfiguration()

        // Configure the movie output connection AFTER commit — connections are
        // fully populated only once the session configuration is committed.
        if let connection = movieOutput.connection(with: .video) {
            if connection.isVideoStabilizationSupported {
                connection.preferredVideoStabilizationMode = .off
            }
            if connection.isVideoMirroringSupported {
                connection.automaticallyAdjustsVideoMirroring = false
                connection.isVideoMirrored = true
            }
            // Bake portrait rotation into the file so playback matches the preview.
            if #available(iOS 17.0, *) {
                if connection.isVideoRotationAngleSupported(90) {
                    connection.videoRotationAngle = 90
                }
            } else {
                if connection.isVideoOrientationSupported {
                    connection.videoOrientation = .portrait
                }
            }
        }

        return true
    }

    private func pickVideoDevice() -> AVCaptureDevice? {
        let front = AVCaptureDevice.DiscoverySession(
            deviceTypes: [.builtInWideAngleCamera, .builtInTrueDepthCamera],
            mediaType: .video,
            position: .front
        )
        if let device = front.devices.first { return device }

        let back = AVCaptureDevice.DiscoverySession(
            deviceTypes: [.builtInWideAngleCamera, .builtInUltraWideCamera],
            mediaType: .video,
            position: .back
        )
        if let device = back.devices.first { return device }

        return AVCaptureDevice.default(for: .video)
    }

    private func teardownSession() {
        if session.isRunning {
            session.stopRunning()
        }
    }

    /// Poll on session queue only — never blocks the main thread.
    private func waitUntilRunning(maxWait: TimeInterval) -> Bool {
        let deadline = Date().addingTimeInterval(maxWait)
        while !session.isRunning && Date() < deadline {
            Thread.sleep(forTimeInterval: 0.05)
        }
        return session.isRunning
    }

    private func prepareAudioSession() -> Bool {
        do {
            let audio = AVAudioSession.sharedInstance()
            try audio.setCategory(
                .playAndRecord,
                mode: .videoRecording,
                options: [.defaultToSpeaker, .allowBluetooth, .mixWithOthers]
            )
            try audio.setActive(true)
            return true
        } catch {
            return false
        }
    }

    static func prepareClipPlayback() {
        do {
            let audio = AVAudioSession.sharedInstance()
            try audio.setCategory(.playback, mode: .moviePlayback, options: [.defaultToSpeaker])
            try audio.setActive(true)
        } catch {}
    }

    private func cameraUnavailableMessage() -> String {
        #if targetEnvironment(simulator)
        return "Camera is unavailable in Simulator. Run on a physical iPhone to record."
        #else
        return "Could not start the camera. Close other apps using the camera and try again."
        #endif
    }

    @MainActor
    private func setNotReady(message: String) {
        isReady = false
        sessionConfigured = false
        errorMessage = message
    }

    @MainActor
    private func failRecording(message: String) {
        errorMessage = message
        isRecording = false
        completion?(nil, 0)
        completion = nil
        recordStartedAt = nil
    }

    @MainActor
    private func finishRecording(
        outputFileURL: URL?,
        output: AVCaptureFileOutput,
        error: Error?,
        forced: Bool = false
    ) {
        isRecording = false
        defer {
            completion = nil
            recordStartedAt = nil
        }

        if let error {
            let code = (error as NSError).code
            if code != AVError.recordingAlreadyInProgress.rawValue && code != -11806 {
                errorMessage = error.localizedDescription
            }
            completion?(nil, 0)
            return
        }

        guard let outputFileURL else {
            if forced { completion?(nil, 0) }
            return
        }

        let reported = Int(CMTimeGetSeconds(output.recordedDuration) * 1000)
        let durationMs = RecordHelpers.effectiveDurationMs(reported: reported, startedAt: recordStartedAt)
        completion?(outputFileURL, durationMs)
    }
}

extension RecordCameraRecorder: AVCaptureFileOutputRecordingDelegate {
    func fileOutput(
        _ output: AVCaptureFileOutput,
        didFinishRecordingTo outputFileURL: URL,
        from connections: [AVCaptureConnection],
        error: Error?
    ) {
        DispatchQueue.main.async {
            self.finishRecording(outputFileURL: outputFileURL, output: output, error: error)
        }
    }
}

// MARK: - Stable camera preview (no @ObservedObject — avoids SwiftUI rebind loops)

final class CameraPreviewController: UIViewController {
    private var previewLayer: AVCaptureVideoPreviewLayer?

    func attach(session: AVCaptureSession) {
        if let existing = previewLayer, existing.session === session {
            existing.frame = view.bounds
            if let connection = existing.connection, connection.isEnabled == false {
                connection.isEnabled = true
            }
            return
        }

        previewLayer?.removeFromSuperlayer()
        let layer = AVCaptureVideoPreviewLayer(session: session)
        layer.videoGravity = .resizeAspectFill
        if #available(iOS 17.0, *) {
            layer.connection?.videoRotationAngle = 90
        } else if let connection = layer.connection {
            connection.videoOrientation = .portrait
        }
        view.layer.insertSublayer(layer, at: 0)
        previewLayer = layer
        layer.frame = view.bounds
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        previewLayer?.frame = view.bounds
    }
}

struct CameraPreviewRepresentable: UIViewControllerRepresentable {
    let session: AVCaptureSession

    func makeUIViewController(context: Context) -> CameraPreviewController {
        let controller = CameraPreviewController()
        controller.view.backgroundColor = .black
        controller.attach(session: session)
        return controller
    }

    func updateUIViewController(_ controller: CameraPreviewController, context: Context) {
        controller.attach(session: session)
    }
}
