import { FolderOpenIcon, MusicNoteIcon, NotePencilIcon } from "@phosphor-icons/react";
import { Button } from "../../components/Button";
import { usePlaybackEngine } from "../../state/PlaybackEngineContext";
import { formatSaveTime } from "../../lib/formatSaveTime";
import { greetingFor } from "./greeting";
import { useRecentLibrary } from "./useRecentLibrary";

interface HomePageProps {
  onOpenSong: (songId: string) => void;
  onBrowseLibrary: () => void;
  onNewFromText: () => void;
}

export function HomePage({ onOpenSong, onBrowseLibrary, onNewFromText }: HomePageProps) {
  const engine = usePlaybackEngine();
  const { songs, thumbnails } = useRecentLibrary(engine.saveCount);
  return (
    <div className="home">
      <header className="home__hero">
        <h1 className="home__greeting">{greetingFor(new Date().getHours())}</h1>
        <div className="home__actions">
          <Button variant="accent" onClick={onBrowseLibrary}>
            <FolderOpenIcon weight="fill" />
            Browse library
          </Button>
          <Button onClick={onNewFromText}>
            <NotePencilIcon weight="fill" />
            New from text sheet
          </Button>
        </div>
      </header>
      <section className="home__section">
        <h2 className="home__heading">Recently played</h2>
        {songs.length === 0 ? (
          <p className="home__empty">Nothing played yet. Songs you play show up here.</p>
        ) : (
          <ul className="home__recent" aria-label="Recently played">
            {songs.map((song) => (
              <li key={song.songId} className="home__recent-item">
                <button type="button" className="home__song" aria-label={song.name} onClick={() => onOpenSong(song.songId)}>
                  <span className="home__cover">
                    {thumbnails[song.songId] ? (
                      <img src={thumbnails[song.songId]} alt="" draggable={false} />
                    ) : (
                      <MusicNoteIcon weight="fill" />
                    )}
                  </span>
                  <span className="home__song-name" data-testid="recent-name">
                    {song.name}
                  </span>
                  <span className="home__song-time">{formatSaveTime(song.lastPlayed)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
