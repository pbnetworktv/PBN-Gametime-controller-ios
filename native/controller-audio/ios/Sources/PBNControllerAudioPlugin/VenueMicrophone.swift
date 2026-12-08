import AVFoundation
import AVKit
import UIKit

// The controller owns all session changes. Only short-lived PCM buffers cross
// from the input tap to the selected output. No file, encoder or transport.
final class VenueMicrophone {
    private let session = AVAudioSession.sharedInstance()
    private var engine: AVAudioEngine?
    private var monitor: AVAudioPlayerNode?
    private var outputIDs: [String] = []
    private var lease: Timer?
    private var expires = 0.0
    private var observers: [NSObjectProtocol] = []
    private var nextMeter = 0.0
    private(set) var token: String?
    var changed: ((String) -> Void)?
    var level: ((Float) -> Void)?
    var gain: Float = 0.5 { didSet { mix() } }
    var official = false { didSet { mix() } }

    private var outputs: [AVAudioSessionPortDescription] { session.currentRoute.outputs }
    private var external: Bool {
        let allowed: Set<AVAudioSession.Port> = [.bluetoothA2DP, .headphones, .lineOut, .usbAudio, .HDMI]
        return !outputs.isEmpty && outputs.allSatisfy { allowed.contains($0.portType) }
    }
    private var safeRoute: Bool {
        external && outputs.map(\.uid) == outputIDs &&
        session.currentRoute.inputs.count == 1 && session.currentRoute.inputs.first?.portType == .builtInMic
    }
    var status: [String: Any] {
        ["output": outputs.map(\.portName).joined(separator: ", "), "external": external,
         "active": token != nil, "hold": token ?? "", "version": 1]
    }

    init() {
        let center = NotificationCenter.default
        for name in [UIApplication.willResignActiveNotification, UIApplication.didEnterBackgroundNotification,
                     AVAudioSession.mediaServicesWereLostNotification, AVAudioSession.mediaServicesWereResetNotification] {
            observers.append(center.addObserver(forName: name, object: nil, queue: .main) { [weak self] _ in
                self?.stop("Microphone muted.")
            })
        }
        observers.append(center.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: .main) { [weak self] note in
            if (note.userInfo?[AVAudioSessionInterruptionTypeKey] as? NSNumber)?.uintValue == AVAudioSession.InterruptionType.began.rawValue {
                self?.stop("Audio interrupted. Hold again to speak.")
            }
        })
        observers.append(center.addObserver(forName: .AVAudioEngineConfigurationChange, object: nil, queue: .main) { [weak self] note in
            guard let self = self, let source = note.object as? AVAudioEngine, source === self.engine else { return }
            self.stop("Audio configuration changed. Hold again to speak.")
        })
        observers.append(center.addObserver(forName: AVAudioSession.routeChangeNotification, object: session, queue: .main) { [weak self] note in
            guard let self = self else { return }
            let reason = (note.userInfo?[AVAudioSessionRouteChangeReasonKey] as? NSNumber)?.uintValue
            if self.token != nil && (!self.safeRoute || reason == AVAudioSession.RouteChangeReason.oldDeviceUnavailable.rawValue) {
                self.stop("Output changed. Microphone muted.")
            } else { self.changed?("") }
        })
    }

    deinit {
        lease?.invalidate()
        observers.forEach(NotificationCenter.default.removeObserver)
        engine?.stop()
    }

    static func failure(_ message: String) -> NSError {
        NSError(domain: "PBNVenueAudio", code: 1, userInfo: [NSLocalizedDescriptionKey: message])
    }

    func begin(_ hold: String) throws {
        guard token == nil, UIApplication.shared.applicationState == .active, external else {
            throw Self.failure("Connect a Bluetooth or wired speaker, then hold to talk.")
        }
        // Permission prompts never arm a transmission. The operator must press
        // again after granting access, even if the original touch is still down.
        switch session.recordPermission {
        case .granted: break
        case .undetermined:
            session.requestRecordPermission { [weak self] allowed in
                DispatchQueue.main.async { self?.changed?(allowed ? "Microphone ready. Hold again to speak." : "Allow microphone access in iOS Settings.") }
            }
            throw Self.failure("Allow microphone access, then hold again to speak.")
        default: throw Self.failure("Allow microphone access in iOS Settings.")
        }
        let previous = outputs.map(\.uid)
        if session.category != .playAndRecord || !session.categoryOptions.contains(.allowBluetoothA2DP) {
            guard !official else { throw Self.failure("Wait for the official announcement, then hold again.") }
            try session.setCategory(.playAndRecord, mode: .default, options: [.allowBluetoothA2DP, .mixWithOthers])
        }
        try session.setActive(true)
        guard let input = session.availableInputs?.first(where: { $0.portType == .builtInMic }) else {
            throw Self.failure("The device microphone is unavailable.")
        }
        if session.preferredInput?.uid != input.uid { try session.setPreferredInput(input) }
        outputIDs = previous
        guard safeRoute else { throw Self.failure("Select the external speaker and hold again.") }
        let graph = AVAudioEngine(), player = AVAudioPlayerNode()
        let microphone = graph.inputNode, format = microphone.outputFormat(forBus: 0)
        guard format.sampleRate > 0, format.channelCount > 0, format.commonFormat == .pcmFormatFloat32, !format.isInterleaved else {
            throw Self.failure("This microphone format is unavailable.")
        }
        graph.attach(player)
        graph.connect(player, to: graph.mainMixerNode, format: format)
        player.volume = 0
        engine = graph
        monitor = player
        token = hold
        // Bound both queued time and memory. A stalled main thread drops input
        // instead of playing delayed speech after a release or route change.
        let slots = DispatchSemaphore(value: 3)
        microphone.installTap(onBus: 0, bufferSize: 512, format: format) { [weak self] buffer, _ in
            guard slots.wait(timeout: .now()) == .success else { return }
            let captured = ProcessInfo.processInfo.systemUptime
            let frames = Int(buffer.frameLength)
            guard frames > 0, let samples = buffer.floatChannelData,
                  let copy = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: buffer.frameLength),
                  let destination = copy.floatChannelData else { slots.signal(); return }
            copy.frameLength = buffer.frameLength
            var power: Float = 0
            for index in 0..<frames { power += samples[0][index] * samples[0][index] }
            for channel in 0..<Int(format.channelCount) { destination[channel].update(from: samples[channel], count: frames) }
            let rms = sqrt(power / Float(frames))
            DispatchQueue.main.async { [weak self] in
                guard let self = self, self.token == hold, self.safeRoute,
                      UIApplication.shared.applicationState == .active, self.expires > ProcessInfo.processInfo.systemUptime else {
                    slots.signal()
                    if self?.token == hold { self?.stop("Microphone muted.") }
                    return
                }
                let now = ProcessInfo.processInfo.systemUptime
                guard now - captured < 0.12 else { slots.signal(); return }
                if now >= self.nextMeter {
                    self.nextMeter = now + 0.09
                    self.level?(min(1, max(0, (20 * log10(max(0.001, rms)) + 60) / 60)))
                }
                guard !self.official else { slots.signal(); return }
                player.scheduleBuffer(copy, completionCallbackType: .dataConsumed) { _ in slots.signal() }
            }
        }
        do {
            renew(hold)
            try graph.start()
            guard safeRoute else { throw Self.failure("The external audio route changed.") }
            mix()
            player.play()
            lease = Timer.scheduledTimer(withTimeInterval: 0.25, repeats: true) { [weak self] _ in
                guard let self = self else { return }
                if self.expires <= ProcessInfo.processInfo.systemUptime || !self.safeRoute { self.stop("Microphone muted.") }
            }
            changed?("")
        } catch { stop(""); throw error }
    }

    func renew(_ hold: String) {
        if token == hold { expires = ProcessInfo.processInfo.systemUptime + 1.25 }
    }
    private func mix() { monitor?.volume = official ? 0 : gain }

    func stop(_ message: String) {
        guard token != nil else { return }
        token = nil
        monitor?.volume = 0
        monitor?.stop()
        engine?.inputNode.removeTap(onBus: 0)
        engine?.stop()
        monitor = nil
        engine = nil
        lease?.invalidate()
        lease = nil
        level?(0)
        changed?(message)
    }
}

// The system route picker requires a real UIKit touch. Present its native
// control instead of attempting to synthesize a press from JavaScript.
final class VenueOutputPicker: UIViewController {
    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        let title = UILabel()
        title.text = "Select an audio output"
        let picker = AVRoutePickerView()
        picker.accessibilityLabel = "Choose speaker"
        picker.heightAnchor.constraint(equalToConstant: 64).isActive = true
        let done = UIButton(type: .system)
        done.setTitle("Done", for: .normal)
        done.addTarget(self, action: #selector(closePicker), for: .touchUpInside)
        let stack = UIStackView(arrangedSubviews: [title, picker, done])
        stack.axis = .vertical
        stack.alignment = .center
        stack.spacing = 12
        stack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(stack)
        NSLayoutConstraint.activate([stack.centerXAnchor.constraint(equalTo: view.centerXAnchor), stack.centerYAnchor.constraint(equalTo: view.centerYAnchor), picker.widthAnchor.constraint(equalToConstant: 80)])
    }
    @objc private func closePicker() { dismiss(animated: true) }
}
