package edu.urec.matt

import android.app.*
import android.content.*
import android.media.*
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.os.Build
import android.os.IBinder
import android.speech.tts.TextToSpeech
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class MattPocketModule : Module() {
  private var speech: TextToSpeech? = null
  private var tone: ToneGenerator? = null
  private var ready = false
  private var pending: String? = null
  private val context get() = requireNotNull(appContext.reactContext)

  override fun definition() = ModuleDefinition {
    Name("MattPocket")
    Events("reply", "interrupted")
    AsyncFunction("start") {
      MattWorkoutService.event = { name -> sendEvent(name, emptyMap<String, Any>()) }
      val intent = Intent(context, MattWorkoutService::class.java)
      if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(intent) else context.startService(intent)
    }
    AsyncFunction("speak") { line: String ->
      if (ready) speech?.speak(line, TextToSpeech.QUEUE_FLUSH, null, "matt") else {
        pending = line
        if (speech == null) speech = TextToSpeech(context) { status ->
          ready = status == TextToSpeech.SUCCESS
          if (ready) pending?.let { speech?.speak(it, TextToSpeech.QUEUE_FLUSH, null, "matt") }
          pending = null
        }
      }
    }
    Function("tone") {
      if (tone == null) tone = ToneGenerator(AudioManager.STREAM_MUSIC, 45)
      tone?.startTone(ToneGenerator.TONE_PROP_BEEP, 100)
    }
    AsyncFunction("stop") { stop() }
    OnDestroy { stop() }
  }

  private fun stop() {
    MattWorkoutService.event = null
    appContext.reactContext?.let { it.stopService(Intent(it, MattWorkoutService::class.java)) }
    speech?.stop()
    speech?.shutdown()
    speech = null
    pending = null
    ready = false
    tone?.release()
    tone = null
  }
}

class MattWorkoutService : Service() {
  companion object { var event: ((String) -> Unit)? = null }
  private lateinit var session: MediaSession
  private val noisy = object : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) { event?.invoke("interrupted") }
  }
  private val focus = AudioManager.OnAudioFocusChangeListener { change ->
    if (change == AudioManager.AUDIOFOCUS_LOSS || change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) event?.invoke("interrupted")
  }

  override fun onCreate() {
    super.onCreate()
    val id = "matt-workout"
    val manager = getSystemService(NotificationManager::class.java)
    val builder = if (Build.VERSION.SDK_INT >= 26) {
      manager.createNotificationChannel(NotificationChannel(id, "Matt workouts", NotificationManager.IMPORTANCE_LOW))
      Notification.Builder(this, id)
    } else Notification.Builder(this)
    session = MediaSession(this, "Matt workout")
    session.setCallback(object : MediaSession.Callback() {
      override fun onPlay() { event?.invoke("reply") }
      override fun onPause() { event?.invoke("reply") }
    })
    session.setPlaybackState(PlaybackState.Builder().setActions(PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PAUSE or PlaybackState.ACTION_PLAY_PAUSE)
      .setState(PlaybackState.STATE_PLAYING, PlaybackState.PLAYBACK_POSITION_UNKNOWN, 1f).build())
    session.isActive = true
    val notice = builder.setContentTitle("Workout with Matt").setSmallIcon(android.R.drawable.ic_lock_silent_mode_off)
      .setStyle(Notification.MediaStyle().setMediaSession(session.sessionToken)).setOngoing(true).build()
    startForeground(3241, notice)
    getSystemService(AudioManager::class.java).requestAudioFocus(focus, AudioManager.STREAM_VOICE_CALL, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
    val filter = IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY)
    if (Build.VERSION.SDK_INT >= 33) registerReceiver(noisy, filter, RECEIVER_NOT_EXPORTED) else registerReceiver(noisy, filter)
  }
  override fun onBind(intent: Intent?): IBinder? = null
  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int) = START_NOT_STICKY
  override fun onDestroy() {
    unregisterReceiver(noisy)
    getSystemService(AudioManager::class.java).abandonAudioFocus(focus)
    session.release()
    super.onDestroy()
  }
}
