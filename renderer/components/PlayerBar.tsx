import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBackwardStep, faForwardStep, faPlay, faPause, faStop } from '@fortawesome/free-solid-svg-icons';
import type { PlayerState } from '../state/usePlayerState';
import { initialsFor, artworkStyle, artworkSource, trackSource, formatDuration } from '../utils/library';

interface PlayerBarProps {
  player: PlayerState;
}

export function PlayerBar({ player }: PlayerBarProps) {
  const { nowPlaying, playingTrack } = player;

  if (!player.playerVisible || !nowPlaying || !playingTrack) {
    return null;
  }

  const { entry } = nowPlaying;

  return (
    <>
      <div className="player-bar">
        <div className="player-bar__info">
          <div className="player-bar__art" style={artworkStyle(entry.artworkSeed)}>
            {artworkSource(entry) ? (
              <img
                className="player-bar__art--image"
                src={artworkSource(entry) ?? ''}
                alt={`${entry.album} cover`}
              />
            ) : (
              <span>{initialsFor(entry.album)}</span>
            )}
          </div>
          <div className="player-bar__meta">
            <strong>
              {String(playingTrack.track_number).padStart(2, '0')} · {playingTrack.title}
            </strong>
            <span>
              {entry.artist} · {entry.album}
            </span>
          </div>
        </div>

        <div className="player-bar__center">
          <div className="player-bar__controls" role="group" aria-label="Playback controls">
            <button
              className="button button--ghost player-bar__icon"
              type="button"
              aria-label="Previous track"
              disabled={!entry.tracks[nowPlaying.trackIndex - 1]}
              onClick={() => player.stepTrack(-1)}
            >
              <FontAwesomeIcon icon={faBackwardStep} />
            </button>
            <button
              className="button button--primary player-bar__icon player-bar__icon--primary"
              type="button"
              aria-label={player.isPlaying ? 'Pause' : 'Play'}
              onClick={() => player.togglePlayback()}
            >
              <FontAwesomeIcon icon={player.isPlaying ? faPause : faPlay} />
            </button>
            <button
              className="button button--ghost player-bar__icon"
              type="button"
              aria-label="Next track"
              disabled={!entry.tracks[nowPlaying.trackIndex + 1]}
              onClick={() => player.stepTrack(1)}
            >
              <FontAwesomeIcon icon={faForwardStep} />
            </button>
            <button
              className="button button--ghost player-bar__icon"
              type="button"
              aria-label="Stop and close player"
              onClick={() => player.stopPlayback()}
            >
              <FontAwesomeIcon icon={faStop} />
            </button>
          </div>

          <div className="player-bar__timeline">
            <span>{formatDuration(player.currentTime)}</span>
            <input
              type="range"
              min={0}
              max={Math.max(player.previewTrackDuration, 1)}
              step={1}
              value={Math.min(player.currentTime, Math.max(player.previewTrackDuration, 1))}
              aria-label="Playback position"
              onChange={(event) => {
                player.updateSeek(Number(event.target.value));
              }}
              onInput={(event) => {
                player.updateSeek(Number((event.target as HTMLInputElement).value));
              }}
              style={{ ['--track-progress' as string]: `${player.playbackProgress}%` }}
            />
            <span>{formatDuration(player.previewTrackDuration)}</span>
          </div>
        </div>

        <div aria-hidden="true" />
      </div>

      <audio
        key={`${entry.id}-${playingTrack.track_number}-${playingTrack.file}`}
        ref={player.audioRef}
        className="library-player__audio"
        preload="metadata"
        src={trackSource(entry, playingTrack.file)}
        onLoadedMetadata={(event) => {
          player.handleLoadedMetadata(
            event.currentTarget.duration,
            event.currentTarget.currentTime
          );
        }}
        onEnded={() => player.handleTrackEnded()}
      />
    </>
  );
}
