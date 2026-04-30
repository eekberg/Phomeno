import { useEffect, useRef, useState } from 'react';
import type { LibraryEntry } from '../../core/library/schema';

export type NowPlaying = {
  entry: LibraryEntry;
  trackIndex: number;
};

export function usePlayerState() {
  const [playerVisible, setPlayerVisible] = useState(false);
  const [nowPlaying, setNowPlaying] = useState<NowPlaying | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [playerDuration, setPlayerDuration] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const playingTrack = nowPlaying?.entry.tracks[nowPlaying.trackIndex] ?? null;
  const previewTrackDuration = playerDuration || playingTrack?.duration || 0;
  const playbackProgress =
    previewTrackDuration > 0 ? Math.min((currentTime / previewTrackDuration) * 100, 100) : 0;

  // Reset audio position when track changes
  useEffect(() => {
    const audioElement = audioRef.current;
    if (!audioElement || !playingTrack || !nowPlaying?.entry) {
      return;
    }

    audioElement.currentTime = 0;
    setCurrentTime(0);
    setPlayerDuration(0);

    if (isPlaying) {
      void audioElement.play().catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setIsPlaying(false);
      });
    }
    // intentionally omitting isPlaying — we only want this when the track/entry changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playingTrack?.file, nowPlaying?.entry.id]);

  // Play or pause in response to isPlaying changes
  useEffect(() => {
    const audioElement = audioRef.current;
    if (!audioElement || !playingTrack) {
      return;
    }

    if (isPlaying) {
      void audioElement.play().catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setIsPlaying(false);
      });
      return;
    }

    audioElement.pause();
  }, [isPlaying, playingTrack?.file]);

  // Sync audio element events back to state
  useEffect(() => {
    const audioElement = audioRef.current;
    if (!audioElement) {
      return;
    }

    function handlePlay() {
      setIsPlaying(true);
    }

    function handlePause() {
      setIsPlaying(false);
    }

    function handleDurationChange() {
      setPlayerDuration(audioElement!.duration || playingTrack?.duration || 0);
    }

    function handleTimeUpdate() {
      setCurrentTime(audioElement!.currentTime);
    }

    audioElement.addEventListener('play', handlePlay);
    audioElement.addEventListener('pause', handlePause);
    audioElement.addEventListener('durationchange', handleDurationChange);
    audioElement.addEventListener('timeupdate', handleTimeUpdate);

    return () => {
      audioElement.removeEventListener('play', handlePlay);
      audioElement.removeEventListener('pause', handlePause);
      audioElement.removeEventListener('durationchange', handleDurationChange);
      audioElement.removeEventListener('timeupdate', handleTimeUpdate);
    };
  }, [playingTrack?.duration, playingTrack?.file]);

  // Toggle the player-bar-open class on <html> for padding-bottom on .app-main
  useEffect(() => {
    if (playerVisible && playingTrack) {
      document.documentElement.classList.add('player-bar-open');
    } else {
      document.documentElement.classList.remove('player-bar-open');
    }
    return () => {
      document.documentElement.classList.remove('player-bar-open');
    };
  }, [playerVisible, playingTrack]);

  function playEntry(entry: LibraryEntry, trackIndex: number) {
    if (!entry.tracks[trackIndex]) {
      return;
    }
    setNowPlaying({ entry, trackIndex });
    setIsPlaying(true);
    setPlayerVisible(true);
  }

  function togglePlayback() {
    if (!playingTrack) {
      return;
    }
    if (!isPlaying) {
      setPlayerVisible(true);
    }
    setIsPlaying((current) => !current);
  }

  function stepTrack(direction: -1 | 1) {
    if (!nowPlaying) {
      return;
    }
    const nextIndex = nowPlaying.trackIndex + direction;
    if (!nowPlaying.entry.tracks[nextIndex]) {
      return;
    }
    setNowPlaying((current) => (current ? { ...current, trackIndex: nextIndex } : null));
    setIsPlaying(true);
  }

  function updateSeek(value: number) {
    const audioElement = audioRef.current;
    if (audioElement) {
      audioElement.currentTime = value;
    }
    setCurrentTime(value);
  }

  function stopPlayback() {
    const audioElement = audioRef.current;
    if (audioElement) {
      audioElement.pause();
      audioElement.currentTime = 0;
    }
    setIsPlaying(false);
    setCurrentTime(0);
    setPlayerVisible(false);
  }

  function handleLoadedMetadata(duration: number, currentTime: number) {
    setPlayerDuration(duration || playingTrack?.duration || 0);
    setCurrentTime(currentTime);
  }

  function handleTrackEnded() {
    if (!nowPlaying) {
      return;
    }
    const nextIndex = nowPlaying.trackIndex + 1;
    if (nowPlaying.entry.tracks[nextIndex]) {
      setNowPlaying({ ...nowPlaying, trackIndex: nextIndex });
      setIsPlaying(true);
      return;
    }
    setIsPlaying(false);
    setCurrentTime(0);
  }

  return {
    playerVisible,
    nowPlaying,
    isPlaying,
    currentTime,
    playerDuration,
    audioRef,
    playingTrack,
    previewTrackDuration,
    playbackProgress,
    playEntry,
    togglePlayback,
    stepTrack,
    updateSeek,
    stopPlayback,
    handleLoadedMetadata,
    handleTrackEnded,
  };
}

export type PlayerState = ReturnType<typeof usePlayerState>;
