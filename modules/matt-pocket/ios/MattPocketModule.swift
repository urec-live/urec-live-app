import ExpoModulesCore
import AVFoundation
import MediaPlayer
import AudioToolbox

public final class MattPocketModule: Module {
  private let speech = AVSpeechSynthesizer()
  private var commands: [(MPRemoteCommand, Any)] = []
  private var observers: [NSObjectProtocol] = []
  private var active = false

  public func definition() -> ModuleDefinition {
    Name("MattPocket")
    Events("reply", "interrupted")
    AsyncFunction("permission") { (promise: Promise) in
      AVAudioSession.sharedInstance().requestRecordPermission { allowed in promise.resolve(allowed) }
    }
    AsyncFunction("start") {
      self.stop()
      let session = AVAudioSession.sharedInstance()
      try session.setCategory(.playAndRecord, mode: .voiceChat, options: [.allowBluetooth, .defaultToSpeaker])
      try session.setActive(true)
      self.active = true
      let center = MPRemoteCommandCenter.shared()
      for command in [center.togglePlayPauseCommand, center.playCommand, center.pauseCommand] {
        let target = command.addTarget { [weak self] _ in
          self?.sendEvent("reply", [:])
          return .success
        }
        self.commands.append((command, target))
      }
      MPNowPlayingInfoCenter.default().nowPlayingInfo = [
        MPMediaItemPropertyTitle: "Workout with Matt", MPMediaItemPropertyArtist: "UREC Live",
        MPNowPlayingInfoPropertyIsLiveStream: true, MPNowPlayingInfoPropertyPlaybackRate: 1.0
      ]
      let notifications = NotificationCenter.default
      self.observers = [
        notifications.addObserver(forName: AVAudioSession.routeChangeNotification, object: session, queue: .main) { [weak self] note in
          if (note.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt) == AVAudioSession.RouteChangeReason.oldDeviceUnavailable.rawValue { self?.interrupt() }
        },
        notifications.addObserver(forName: AVAudioSession.interruptionNotification, object: session, queue: .main) { [weak self] note in
          if (note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt) == AVAudioSession.InterruptionType.began.rawValue { self?.interrupt() }
        }
      ]
    }.runOnQueue(.main)
    AsyncFunction("speak") { (line: String) in
      self.speech.stopSpeaking(at: .immediate)
      self.speech.speak(AVSpeechUtterance(string: line))
    }.runOnQueue(.main)
    Function("tone") { AudioServicesPlaySystemSound(1113) }
    AsyncFunction("stop") { self.stop() }.runOnQueue(.main)
    OnDestroy { self.stop() }
  }
  private func interrupt() {
    stop()
    sendEvent("interrupted", [:])
  }
  private func stop() {
    speech.stopSpeaking(at: .immediate)
    for (command, target) in commands { command.removeTarget(target) }
    commands.removeAll()
    for token in observers { NotificationCenter.default.removeObserver(token) }
    observers.removeAll()
    if active {
      MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
      try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }
    active = false
  }
}
