// Exact's Android host shows a playback notification with play/pause only, and never hands the system's
// previous/next to the app's `previoustrack`/`nexttrack` handlers. This patch adds both, for the notification,
// the lock screen and headset buttons, and shows the artist and the playlist. A passing loss of the sound (a voice
// note, a call) pauses the music and plays it on afterwards, where Exact only pauses it. It edits the Exact checkout for one
// build: `apply` before `bun exact.mjs android --release`, `revert` right after (see docs/mobile.md).
// shortcut: a build-time patch, drop it once Exact forwards media session actions on Android.
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const checkout = process.env.EXACT ?? resolve(dirname(fileURLToPath(import.meta.url)), '../.exact/checkout');
const video = 'host/android/video/src/main/java/dev/exact/video';
const files = {
  player: `${video}/MediaPlayer.kt`,
  service: 'host/android/app/src/playback/java/dev/exact/video/PlaybackService.kt',
  track: `${video}/TrackPlayer.kt`,
};

const trackPlayer = `package dev.exact.video

import androidx.annotation.OptIn
import androidx.media3.common.ForwardingSimpleBasePlayer
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture

/** Ondify patch: offers previous and next to the system, and hands them to the page's handlers. */
@OptIn(UnstableApi::class)
class TrackPlayer(val inner: Player, private val send: (String) -> Unit) : ForwardingSimpleBasePlayer(inner) {
    override fun getState(): State {
        val state = super.getState()
        val commands = state.availableCommands.buildUpon().addAll(
            Player.COMMAND_SEEK_TO_NEXT, Player.COMMAND_SEEK_TO_NEXT_MEDIA_ITEM,
            Player.COMMAND_SEEK_TO_PREVIOUS, Player.COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM,
        ).build()
        return state.buildUpon().setAvailableCommands(commands).build()
    }

    // The page owns the queue: a single-item player sees no next item, so the index here is meaningless.
    override fun handleSeek(mediaItemIndex: Int, positionMs: Long, seekCommand: Int): ListenableFuture<*> = when (seekCommand) {
        Player.COMMAND_SEEK_TO_NEXT, Player.COMMAND_SEEK_TO_NEXT_MEDIA_ITEM -> { send("nexttrack"); Futures.immediateVoidFuture() }
        Player.COMMAND_SEEK_TO_PREVIOUS, Player.COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM -> { send("previoustrack"); Futures.immediateVoidFuture() }
        else -> super.handleSeek(mediaItemIndex, positionMs, seekCommand)
    }
}
`;

const notificationBefore = `            val playing = current.player.playWhenReady
            val icon = if (playing) MediaResources.drawable.exo_notification_pause else MediaResources.drawable.exo_notification_play
            val label = if (playing) MediaResources.string.exo_controls_pause_description else MediaResources.string.exo_controls_play_description
            val action = PendingIntent.getService(this, 0, Intent(this, PlaybackService::class.java).setAction(if (playing) PAUSE else PLAY),
                PendingIntent.FLAG_IMMUTABLE)
            builder.setContentIntent(current.sessionActivity)
                .addAction(Notification.Action.Builder(Icon.createWithResource(this, icon), getText(label), action).build())
                .setStyle(Notification.MediaStyle().setMediaSession(current.platformToken).setShowActionsInCompactView(0))`;

const notificationAfter = `            val playing = current.player.playWhenReady
            val metadata = current.player.mediaMetadata
            fun action(icon: Int, label: Int, command: String, code: Int) = Notification.Action.Builder(
                Icon.createWithResource(this, icon), getText(label),
                PendingIntent.getService(this, code, Intent(this, PlaybackService::class.java).setAction(command), PendingIntent.FLAG_IMMUTABLE),
            ).build()
            builder.setContentIntent(current.sessionActivity)
                .setContentText(metadata.artist)
                .setSubText(metadata.albumTitle)
                .addAction(action(MediaResources.drawable.exo_notification_previous, MediaResources.string.exo_controls_previous_description, PREVIOUS, 1))
                .addAction(if (playing) action(MediaResources.drawable.exo_notification_pause, MediaResources.string.exo_controls_pause_description, PAUSE, 0)
                    else action(MediaResources.drawable.exo_notification_play, MediaResources.string.exo_controls_play_description, PLAY, 0))
                .addAction(action(MediaResources.drawable.exo_notification_next, MediaResources.string.exo_controls_next_description, NEXT, 2))
                .setStyle(Notification.MediaStyle().setMediaSession(current.platformToken).setShowActionsInCompactView(0, 1, 2))`;

const edits = {
  player: [
    // The page's next/previous reach its handlers as a media session action, as on iOS.
    ['playback = claimPlayback.invoke(coveredPlayer ?: exo) {',
      'playback = claimPlayback.invoke(TrackPlayer(coveredPlayer ?: exo) { projection.event(it, "0 0 0") }) {'],
    // "Next" while paused loads a source that has not played yet: keep the notification instead of dropping it.
    ['if (!playedCurrentSource) { closePlayback(); return }', 'if (!playedCurrentSource && playback == null) return'],
    // A passing loss of the sound (a voice note, a call) keeps the claim, so Android says when it ends and the music
    // plays on, as Android asks of a media app; a lasting loss still stops it and lets the claim go.
    ['    private var claim: AudioClaim? = null\n',
      '    private var claim: AudioClaim? = null\n    private var interrupted = false\n'],
    ['            if (change == "focus" || change == "focus-transient") pause(author = false)\n',
      '            when (change) {\n' +
      '                "focus-transient" -> if (!projection.paused) { interrupted = true; projection.pause(); exo.playWhenReady = false }\n' +
      '                "focus-gained" -> if (interrupted) { interrupted = false; play(Ask.RULE) }\n' +
      '                "focus" -> { interrupted = false; pause(author = false) }\n' +
      '            }\n'],
    // The page's echo of that pause must not let the claim go, or the end of the loss is never heard.
    ['    private fun pause(author: Boolean) {\n',
      '    private fun pause(author: Boolean) {\n        if (author && interrupted && projection.paused) return\n'],
    ['        if (ask == Ask.AUTHOR) { overridden = true; resumes = false }\n',
      '        if (ask == Ask.AUTHOR) { overridden = true; resumes = false; interrupted = false }\n'],
    ['resumes = false; overridden = false; speed = 1f; inView = false; timed = false',
      'resumes = false; overridden = false; speed = 1f; inView = false; timed = false; interrupted = false'],
  ],
  service: [
    ['            val loader = if (player is CoverPlayer) {\n                FallbackArtwork(player, artwork,',
      '            val covered = (player as? TrackPlayer)?.inner ?: player\n            val loader = if (covered is CoverPlayer) {\n                FallbackArtwork(covered, artwork,'],
    ['            PAUSE -> session?.player?.pause()\n',
      '            PAUSE -> session?.player?.pause()\n            PREVIOUS -> session?.player?.seekToPrevious()\n            NEXT -> session?.player?.seekToNext()\n'],
    ['        private const val PAUSE = "dev.exact.video.PAUSE_PLAYBACK"\n',
      '        private const val PAUSE = "dev.exact.video.PAUSE_PLAYBACK"\n        private const val PREVIOUS = "dev.exact.video.PREVIOUS_TRACK"\n        private const val NEXT = "dev.exact.video.NEXT_TRACK"\n'],
    [notificationBefore, notificationAfter],
  ],
};

function apply() {
  for (const [key, list] of Object.entries(edits)) {
    const path = resolve(checkout, files[key]);
    let text = readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
    for (const [before, after] of list) {
      if (text.split(before).length !== 2) throw new Error(`${files[key]}: the code to patch changed, check: ${before.split('\n')[0].trim()}`);
      text = text.replace(before, after);
    }
    writeFileSync(path, text);
  }
  writeFileSync(resolve(checkout, files.track), trackPlayer);
  console.log('media controls patch applied');
}

function revert() {
  execFileSync('git', ['-C', checkout, 'checkout', '--', files.player, files.service], { stdio: 'inherit' });
  rmSync(resolve(checkout, files.track), { force: true });
  console.log('media controls patch reverted');
}

const verb = process.argv[2];
if (verb === 'apply') apply();
else if (verb === 'revert') revert();
else {
  console.error('usage: bun tools/android-media-controls.mjs apply|revert');
  process.exit(2);
}
