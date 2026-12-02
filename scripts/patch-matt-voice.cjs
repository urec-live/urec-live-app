// ElevenLabs 1.27 eagerly publishes a microphone during the WebRTC handshake.
// Matt joins as a listener. The first explicit reply publishes the microphone,
// and LiveKit releases the underlying track after every reply.
const fs = require("node:fs");
const path = require("node:path");
const dir = path.dirname(require.resolve("@elevenlabs/client"));
const file = path.join(dir, "utils/WebRTCConnection.js");
const original = fs.readFileSync(file, "utf8");
if (!original.includes("const mattPocket =")) {
  const room =
    "const room = new Room(singlePeerConnection === undefined ? undefined : { singlePeerConnection });";
  const mic = "const micEnabled = config.textOnly";
  if (!original.includes(room) || !original.includes(mic)) {
    throw new Error(
      "Review Matt push-to-talk integration for this ElevenLabs SDK version.",
    );
  }
  fs.writeFileSync(
    file,
    original
      .replace(
        room,
        [
          "const mattPocket = config.dynamicVariables?.urec_pocket_mode === true;",
          "const room = new Room({ singlePeerConnection, ...(mattPocket ? { publishDefaults: { stopMicTrackOnMute: true } } : {}) });",
        ].join("\n        "),
      )
      .replace(mic, "const micEnabled = config.textOnly || mattPocket"),
  );
}

// The ElevenLabs volume controller has no browser audio adapter on React Native.
const clientSource = fs.readFileSync(file, "utf8");
if (!clientSource.includes("this.mattOutputVolume = volume;")) {
  const volume = "this.audioAdapter?.setVolume(volume);";
  const subscription = "const remoteAudioTrack = track;";
  if (!clientSource.includes(volume) || !clientSource.includes(subscription)) {
    throw new Error("Review Matt output volume integration for this ElevenLabs SDK version.");
  }
  fs.writeFileSync(file, clientSource
    .replace(volume, `if (this.audioAdapter) {
            this.audioAdapter.setVolume(volume);
            return;
        }
        this.mattOutputVolume = volume;
        for (const participant of this.room.remoteParticipants.values()) {
            if (!participant.identity.includes("agent")) continue;
            for (const publication of participant.audioTrackPublications.values()) {
                publication.track?.setVolume(volume);
            }
        }`)
    .replace(subscription, subscription + "\n                if (!this.audioAdapter && this.mattOutputVolume !== undefined) track.setVolume(this.mattOutputVolume);"));
}

// The foreground service owns audio focus during rests as well as speech.
// Two focus owners in the same app would interrupt each other on Android.
const nativeDir = path.dirname(require.resolve("@elevenlabs/react-native"));
const nativeFile = path.join(nativeDir, "index.react-native.js");
const nativeSource = fs.readFileSync(nativeFile, "utf8");
if (!nativeSource.includes("manageAudioFocus: false")) {
  const preset = "audioTypeOptions: AndroidAudioTypePresets.communication,";
  const routes = 'preferredOutputList: ["speaker"],';
  if (!nativeSource.includes(preset) || !nativeSource.includes(routes)) {
    throw new Error(
      "Review Matt audio routing for this ElevenLabs native adapter version.",
    );
  }
  fs.writeFileSync(
    nativeFile,
    nativeSource
      .replace(
        preset,
        "audioTypeOptions: options.dynamicVariables?.urec_pocket_mode ? { ...AndroidAudioTypePresets.communication, manageAudioFocus: false } : AndroidAudioTypePresets.communication,",
      )
      .replace(
        routes,
        'preferredOutputList: options.dynamicVariables?.urec_pocket_mode ? ["bluetooth", "headset", "speaker"] : ["speaker"],',
      ),
  );
}
