import AVFoundation
import Capacitor
import Foundation
import UIKit

@objc(PBNControllerAudioPlugin)
public class PBNControllerAudioPlugin: CAPPlugin, CAPBridgedPlugin, AVSpeechSynthesizerDelegate, AVAudioPlayerDelegate {
    public let identifier = "PBNControllerAudioPlugin"
    public let jsName = "PBNControllerAudio"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "shareResult", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openVenue", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "closeVenue", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "venueStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "venueSettings", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "beginMic", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "releaseMic", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "renewMic", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "chooseOutput", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "testBuzzer", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "prepare", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "speak", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "play", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stopSpeech", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise)
    ]

    private var synthesizer = AVSpeechSynthesizer()
    private var speechCall: CAPPluginCall?
    private var utterance: AVSpeechUtterance?
    private var speechDeadline: DispatchWorkItem?
    private var players: [String: AVAudioPlayer] = [:]
    private var playerCalls: [String: CAPPluginCall] = [:]
    private var playerDeadlines: [String: DispatchWorkItem] = [:]
    private var observers: [NSObjectProtocol] = []

    private let microphone = VenueMicrophone()
    private var scope: String?
    private let defaults = UserDefaults.standard
    private var inputs: [String: Float] = [:]
    private var playingOfficial: Bool { utterance != nil || players["voice"] != nil || players["cue"] != nil }
    private func setting(_ key: String, _ fallback: Float) -> Float {
        let value = defaults.object(forKey: "pbn.venue." + key) as? NSNumber
        return min(1, max(0, value?.floatValue ?? fallback))
    }
    private func updateMix() {
        microphone.official = playingOfficial
        microphone.gain = setting("gain", 0.5)
        let music = setting("music", 1)
        let duck = playingOfficial ? Float(0) : microphone.token == nil ? 1 : setting("duck", 0.2)
        let general = players["anthem"] == nil ? music * duck : 0
        for (name, multiplier) in [("music", general), ("anthem", music * duck)] {
            players[name]?.setVolume((inputs[name] ?? 1) * multiplier, fadeDuration: duck < 1 ? 0.06 : 0.35)
        }
        // Game Time's existing menu music player shares this device session.
        NotificationCenter.default.post(name: Notification.Name("PBNVenueMix"), object: nil,
            userInfo: ["level": scope == nil ? Float(1) : general, "active": scope != nil])
    }

    @objc func openVenue(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let scope = call.getString("scope"), !scope.isEmpty else { call.reject("Missing controller."); return }
            if self.scope != scope { self.microphone.stop("") }
            self.scope = scope
            self.updateMix()
            call.resolve(self.microphone.status)
        }
    }
    @objc func closeVenue(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if self.scope == call.getString("scope") {
                self.microphone.stop("")
                self.scope = nil
                self.cancelPlayer(channel: "test", code: "CANCELLED", message: "Controller closed.")
                self.cancelPlayer(channel: "anthem", code: "CANCELLED", message: "Controller closed.")
                self.cancelPlayer(channel: "music", code: "CANCELLED", message: "Controller closed.")
                self.updateMix()
                self.restoreOutputIfIdle()
            }
            call.resolve()
        }
    }
    private func restoreOutputIfIdle() {
        let session = AVAudioSession.sharedInstance()
        guard microphone.token == nil, !playingOfficial, session.category == .playAndRecord,
              scope == nil || !(microphone.status["external"] as? Bool ?? false) else { return }
        try? session.setCategory(.playback, mode: .default, options: [.mixWithOthers])
    }
    @objc func venueStatus(_ call: CAPPluginCall) {
        DispatchQueue.main.async { call.resolve(self.microphone.status) }
    }
    @objc func venueSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.scope != nil, self.scope == call.getString("scope") else { call.reject("Controller closed."); return }
            for key in ["gain", "music", "announcement", "duck"] {
                if let value = call.getDouble(key), value.isFinite {
                    self.defaults.set(min(1, max(0, value)), forKey: "pbn.venue." + key)
                }
            }
            self.updateMix()
            call.resolve()
        }
    }
    @objc func beginMic(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.scope != nil, self.scope == call.getString("scope"), let hold = call.getString("hold"), !hold.isEmpty else {
                call.reject("Open an operator controller to speak."); return
            }
            do { try self.microphone.begin(hold); call.resolve(self.microphone.status) }
            catch { self.restoreOutputIfIdle(); call.reject(error.localizedDescription, "MIC_UNAVAILABLE", error) }
        }
    }
    @objc func releaseMic(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if self.microphone.token == call.getString("hold") { self.microphone.stop("") }
            call.resolve()
        }
    }
    @objc func renewMic(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let hold = call.getString("hold") { self.microphone.renew(hold) }
            call.resolve(self.microphone.status)
        }
    }
    @objc func shareResult(_ call: CAPPluginCall) {
        guard let encoded = call.getString("png"), encoded.utf8.count < 12000000,
              let data = Data(base64Encoded: encoded),
              data.starts(with: [137,80,78,71,13,10,26,10]),
              let image = UIImage(data: data) else {
            call.reject("Invalid result graphic")
            return
        }
        DispatchQueue.main.async {
            guard let parent = self.bridge?.viewController, parent.presentedViewController == nil else {
                call.reject("Close the other panel before sharing.")
                return
            }
            let sheet = UIActivityViewController(activityItems: [image], applicationActivities: nil)
            if let popover = sheet.popoverPresentationController {
                popover.sourceView = parent.view
                popover.sourceRect = CGRect(x: parent.view.bounds.midX, y: parent.view.bounds.midY, width: 1, height: 1)
            }
            sheet.completionWithItemsHandler = { _, _, _, error in
                if let error = error { call.reject(error.localizedDescription) }
                else { call.resolve() }
            }
            parent.present(sheet, animated: true)
        }
    }

    @objc func chooseOutput(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.scope != nil, self.scope == call.getString("scope"), let parent = self.bridge?.viewController, parent.presentedViewController == nil else {
                call.reject("Close the current dialog and try again."); return
            }
            self.microphone.stop("")
            let picker = VenueOutputPicker()
            picker.sheetPresentationController?.detents = [.medium()]
            parent.present(picker, animated: true) { call.resolve() }
        }
    }
    @objc func testBuzzer(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.scope != nil, self.scope == call.getString("scope"), !self.playingOfficial else {
                call.reject("Wait for the official announcement to finish."); return
            }
            guard let url = self.bridge?.config.appLocation.appendingPathComponent("audio/field-reference-beep.mp3") else {
                call.reject("Buzzer unavailable."); return
            }
            do {
                try self.activateSession()
                let player = try AVAudioPlayer(contentsOf: url)
                self.cancelPlayer(channel: "test", code: "CANCELLED", message: "Test replaced.")
                self.players["test"] = player
                player.volume = self.setting("announcement", 1)
                player.delegate = self
                guard player.play() else { self.players.removeValue(forKey: "test"); call.reject("Buzzer unavailable."); return }
                call.resolve()
            } catch { call.reject("Buzzer unavailable.", nil, error) }
        }
    }

    override public func load() {
        microphone.changed = { [weak self] message in
            guard let self = self else { return }
            self.updateMix()
            self.restoreOutputIfIdle()
            var state = self.microphone.status
            state["message"] = message
            self.notifyListeners("venueState", data: state)
        }
        microphone.level = { [weak self] value in self?.notifyListeners("venueLevel", data: ["level": value]) }
        configureSynthesizer()
        let center = NotificationCenter.default
        observers.append(center.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: .main) { [weak self] notification in
            guard let kind = notification.userInfo?[AVAudioSessionInterruptionTypeKey] as? NSNumber,
                  kind.uintValue == AVAudioSession.InterruptionType.began.rawValue else { return }
            self?.cancelSpeech(code: "INTERRUPTED", message: "Speech was interrupted by the system.")
            self?.cancelPlayers(code: "INTERRUPTED", message: "Audio was interrupted by the system.")
        })
        observers.append(center.addObserver(forName: AVAudioSession.mediaServicesWereResetNotification, object: nil, queue: .main) { [weak self] _ in
            guard let self = self else { return }
            self.cancelSpeech(code: "INTERRUPTED", message: "The audio service restarted.")
            self.cancelPlayers(code: "INTERRUPTED", message: "The audio service restarted.")
            self.synthesizer = AVSpeechSynthesizer()
            self.configureSynthesizer()
        })
    }

    deinit {
        speechDeadline?.cancel()
        for deadline in playerDeadlines.values { deadline.cancel() }
        for observer in observers { NotificationCenter.default.removeObserver(observer) }
    }

    private func configureSynthesizer() {
        // One shared playback session preserves the selected speaker/Bluetooth/PA route.
        synthesizer.usesApplicationAudioSession = true
        synthesizer.delegate = self
    }

    private func activateSession() throws {
        let session = AVAudioSession.sharedInstance()
        // Field announcements are core audio and must remain audible in Silent mode.
        // Do not overrideOutputAudioPort: respect the operator's selected output.
        if session.category != .playback && !(session.category == .playAndRecord && scope != nil) {
            try session.setCategory(.playback, mode: .default, options: [.mixWithOthers])
        }
        try session.setActive(true)
    }

    @objc func prepare(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            do {
                try self.activateSession()
                call.resolve()
            } catch {
                call.reject("Could not activate controller audio.", "AUDIO_SESSION_ERROR", error)
            }
        }
    }

    @objc func speak(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let text = call.getString("text")?.trimmingCharacters(in: .whitespacesAndNewlines), !text.isEmpty else {
                call.reject("Speech text is required.", "INVALID_ARGUMENT")
                return
            }
            let rate = call.getDouble("rate") ?? 0.86
            let volume = call.getDouble("volume") ?? 1
            guard rate.isFinite, rate > 0, volume.isFinite, (0...1).contains(volume) else {
                call.reject("Speech rate or volume is invalid.", "INVALID_ARGUMENT")
                return
            }
            do {
                try self.activateSession()
            } catch {
                call.reject("Could not activate controller speech.", "AUDIO_SESSION_ERROR", error)
                return
            }
            self.cancelSpeech(code: "CANCELLED", message: "Speech was replaced.")
            let next = AVSpeechUtterance(string: text)
            let english = AVSpeechSynthesisVoice.speechVoices().filter {
                $0.language.lowercased().hasPrefix("en-") && ($0.gender == .female || $0.name == "Samantha")
            }
            let standard = AVSpeechSynthesisVoice(language: "en-US")
            guard let announcer = english.first(where: { $0.name == "Samantha" })
                ?? english.first(where: { $0.language == "en-US" })
                ?? english.first
                ?? (standard?.gender == .female ? standard : nil) else {
                call.reject("Install a female English voice for Field Manager.", "FEMALE_VOICE_UNAVAILABLE")
                return
            }
            next.voice = announcer
            next.rate = min(AVSpeechUtteranceMaximumSpeechRate, max(AVSpeechUtteranceMinimumSpeechRate, AVSpeechUtteranceDefaultSpeechRate * Float(rate)))
            next.volume = Float(volume) * self.setting("announcement", 1)
            self.cancelPlayer(channel: "test", code: "CANCELLED", message: "Official announcement.")
            self.utterance = next
            self.speechCall = call
            self.updateMix()
            // Native speech has no error delegate. Reject a stalled utterance instead
            // of leaving the JavaScript announcement queue waiting forever.
            let deadline = DispatchWorkItem { [weak self, weak next] in
                guard let self = self, let next = next, self.utterance === next else { return }
                self.cancelSpeech(code: "PLAYBACK_TIMEOUT", message: "Controller speech did not finish.")
            }
            self.speechDeadline = deadline
            DispatchQueue.main.asyncAfter(deadline: .now() + max(20, Double(text.count) * 0.2 / max(0.25, rate) + 10), execute: deadline)
            self.synthesizer.speak(next)
        }
    }

    @objc func play(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let asset = call.getString("asset"),
                  asset.range(of: "^audio/[A-Za-z0-9][A-Za-z0-9._-]*\\.(mp3|m4a|aac|wav|caf)$", options: .regularExpression) != nil else {
                call.reject("Choose a bundled audio file.", "INVALID_ARGUMENT")
                return
            }
            let volume = call.getDouble("volume") ?? 1
            let channel = call.getString("channel") ?? "cue"
            guard volume.isFinite, (0...1).contains(volume), ["voice", "cue", "anthem", "music"].contains(channel) else {
                call.reject("Audio volume or channel is invalid.", "INVALID_ARGUMENT")
                return
            }
            guard let root = self.bridge?.config.appLocation else {
                call.reject("The controller audio bundle is unavailable.", "ASSET_NOT_FOUND")
                return
            }
            let url = root.appendingPathComponent(asset)
            guard FileManager.default.fileExists(atPath: url.path) else {
                call.reject("The bundled audio file is missing: \(asset)", "ASSET_NOT_FOUND")
                return
            }
            do {
                try self.activateSession()
                let next = try AVAudioPlayer(contentsOf: url)
                next.delegate = self
                let official = channel == "cue" || channel == "voice"
                if official { self.cancelPlayer(channel: "test", code: "CANCELLED", message: "Official cue.") }
                next.volume = official ? Float(volume) * self.setting("announcement", 1) : 0
                self.cancelPlayer(channel: channel, code: "CANCELLED", message: "Audio was replaced.")
                self.inputs[channel] = Float(volume)
                self.players[channel] = next
                self.updateMix()
                self.playerCalls[channel] = call
                guard next.prepareToPlay(), next.play() else {
                    self.cancelPlayer(channel: channel, code: "PLAYBACK_ERROR", message: "The controller audio file could not start.")
                    return
                }
                let deadline = DispatchWorkItem { [weak self, weak next] in
                    guard let self = self, let next = next, self.players[channel] === next else { return }
                    self.cancelPlayer(channel: channel, code: "PLAYBACK_TIMEOUT", message: "The controller audio file did not finish.")
                }
                self.playerDeadlines[channel] = deadline
                DispatchQueue.main.asyncAfter(deadline: .now() + max(10, next.duration + 5), execute: deadline)
            } catch {
                call.reject("Could not play controller audio.", "PLAYBACK_ERROR", error)
            }
        }
    }

    @objc func stopSpeech(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.cancelSpeech(code: "CANCELLED", message: "Speech was stopped.")
            self.cancelPlayer(channel: "voice", code: "CANCELLED", message: "Voice audio was stopped.")
            call.resolve()
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.cancelSpeech(code: "CANCELLED", message: "Speech was stopped.")
            for channel in ["cue", "voice", "test"] { self.cancelPlayer(channel: channel, code: "CANCELLED", message: "Audio was stopped.") }
            call.resolve()
        }
    }

    private func cancelSpeech(code: String, message: String) {
        let call = speechCall
        speechCall = nil
        utterance = nil
        speechDeadline?.cancel()
        speechDeadline = nil
        synthesizer.stopSpeaking(at: .immediate)
        updateMix()
        call?.reject(message, code)
    }

    private func cancelPlayers(code: String, message: String) {
        for channel in Array(players.keys) { cancelPlayer(channel: channel, code: code, message: message) }
    }

    private func cancelPlayer(channel: String, code: String, message: String) {
        let call = playerCalls.removeValue(forKey: channel)
        let previous = players.removeValue(forKey: channel)
        playerDeadlines.removeValue(forKey: channel)?.cancel()
        inputs.removeValue(forKey: channel)
        previous?.delegate = nil
        previous?.stop()
        updateMix()
        call?.reject(message, code)
    }

    public func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish finished: AVSpeechUtterance) {
        guard utterance === finished else { return }
        let call = speechCall
        speechCall = nil
        utterance = nil
        speechDeadline?.cancel()
        speechDeadline = nil
        updateMix()
        restoreOutputIfIdle()
        call?.resolve()
    }

    public func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel cancelled: AVSpeechUtterance) {
        guard utterance === cancelled else { return }
        cancelSpeech(code: "CANCELLED", message: "Speech was cancelled.")
    }

    public func audioPlayerDidFinishPlaying(_ finished: AVAudioPlayer, successfully flag: Bool) {
        guard let channel = players.first(where: { $0.value === finished })?.key else { return }
        let call = playerCalls.removeValue(forKey: channel)
        players.removeValue(forKey: channel)
        playerDeadlines.removeValue(forKey: channel)?.cancel()
        updateMix()
        restoreOutputIfIdle()
        if flag { call?.resolve() }
        else { call?.reject("The controller audio file did not finish.", "PLAYBACK_ERROR") }
    }

    public func audioPlayerDecodeErrorDidOccur(_ failed: AVAudioPlayer, error: Error?) {
        guard let channel = players.first(where: { $0.value === failed })?.key else { return }
        let call = playerCalls.removeValue(forKey: channel)
        players.removeValue(forKey: channel)
        playerDeadlines.removeValue(forKey: channel)?.cancel()
        updateMix()
        restoreOutputIfIdle()
        call?.reject("The controller audio file could not be decoded.", "PLAYBACK_ERROR", error)
    }
}
