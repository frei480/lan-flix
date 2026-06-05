import { useEffect, useRef, useState } from 'react';
import VideoCard from './components/VideoCard.jsx';

const API_BASE = '/api';
const PAGE_SIZE = 20;

const LOCALES = {
  en: {
    section: {
      videosPlaylists: 'Videos & Playlists'
    },
    tabs: {
      allVideos: 'All Videos',
      myLists: 'My Lists'
    },
    hero: {
      title: 'Watch Videos Locally',
      description: 'Stream your personal collection from the same network.',
      search: {
        placeholder: 'Search for movies, shows and more...'
      }
    },
    search: {
      results: 'Search Results'
    },
    buttons: {
      search: 'Search',
      clear: 'Clear',
      shareVideo: 'Share video',
      sharePlaylist: 'Share playlist',
      english: 'EN',
      russian: 'RU'
    },
    empty: {
      noVideos: 'No videos yet.',
      noPlaylists: 'No playlists yet.',
      noMatching: 'No matching videos found.',
      noTranscript: 'Transcript is not available yet.',
      noSubtitles: 'No subtitles found.'
    },
    messages: {
      copySuccess: 'Link copied to clipboard',
      loadingMore: 'Scroll to load more',
      loading: 'Loading...'
    },
    playlist: {
      videosCount: '{count} videos'
    }
  },
  ru: {
    section: {
      videosPlaylists: 'Видео и плейлисты'
    },
    tabs: {
      allVideos: 'Все видео',
      myLists: 'Плейлисты'
    },
    hero: {
      title: 'Смотрите видео локально',
      description: 'Трансляция вашей личной коллекции в одной сети.',
      search: {
        placeholder: 'Искать фильмы, шоу и другое...'
      }
    },
    search: {
      results: 'Результаты поиска'
    },
    buttons: {
      search: 'Поиск',
      clear: 'Очистить',
      shareVideo: 'Поделиться видео',
      sharePlaylist: 'Поделиться плейлистом',
      english: 'EN',
      russian: 'RU'
    },
    empty: {
      noVideos: 'Пока нет видео.',
      noPlaylists: 'Плейлистов нет.',
      noMatching: 'Ничего не найдено.',
      noTranscript: 'Транскрипция еще недоступна.',
      noSubtitles: 'Субтитры не найдены.'
    },
    messages: {
      copySuccess: 'Ссылка скопирована в буфер обмена',
      loadingMore: 'Прокрутите для загрузки новых',
      loading: 'Загрузка...'
    },
    playlist: {
      videosCount: '{count} видео'
    }
  }
};

function getTranslation(key, lang) {
  return key.split('.').reduce((obj, part) => (obj && obj[part] !== undefined ? obj[part] : null), LOCALES[lang] || LOCALES.en);
}

function t(key, params = {}, lang = 'ru') {
  let text = getTranslation(key, lang) || key;
  Object.keys(params).forEach((param) => {
    text = text.replace(new RegExp(`\{${param}\}`, 'g'), params[param]);
  });
  return text;
}

function buildSubtitleUrl(filepath) {
  if (!filepath) return '';
  return filepath.replace('/app/videos', '/static/transcriptions').replace(/\.[^/.]+$/, '.vtt');
}

function extractTimestamp(text) {
  if (!text) return null;
  const match = text.match(/\b(\d{1,2}):(\d{2})(?::(\d{2}))?\b/);
  if (!match) return null;

  const [, first, second, third] = match;
  const a = Number(first);
  const b = Number(second);
  const c = third ? Number(third) : null;
  return c !== null ? a * 3600 + b * 60 + c : a * 60 + b;
}

function parseTranscription(text = '') {
  const regex = /(?:^|\n)(?=\d{1,2}:\d{2}(?::\d{2})?\s+)/;
  return text
    .split(regex)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => ({
      timestamp: extractTimestamp(block),
      text: block
    }));
}

function formatTime(seconds) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${minutes}:${String(secs).padStart(2, '0')}`;
}

function getUrlParams() {
  const params = new URLSearchParams(window.location.search);
  return {
    video: params.get('video') ? Number(params.get('video')) : null,
    playlist: params.get('playlist') ? Number(params.get('playlist')) : null,
    t: params.get('t') ? Number(params.get('t')) : 0
  };
}

function generateVideoShareLink(videoId, time = 0) {
  const baseUrl = window.location.origin + window.location.pathname;
  return `${baseUrl}?video=${videoId}&t=${Math.floor(time)}`;
}

function generatePlaylistShareLink(playlistId) {
  const baseUrl = window.location.origin + window.location.pathname;
  return `${baseUrl}?playlist=${playlistId}`;
}

async function copyToClipboard(text) {
  const copyWithExecCommand = (textToCopy) => {
    const textArea = document.createElement('textarea');
    textArea.value = textToCopy;
    textArea.style.position = 'fixed';
    textArea.style.left = '-999999px';
    textArea.style.top = '-999999px';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    try {
      const successful = document.execCommand('copy');
      document.body.removeChild(textArea);
      return successful;
    } catch (err) {
      document.body.removeChild(textArea);
      return false;
    }
  };

  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    return copyWithExecCommand(text);
  } catch (error) {
    console.warn('Clipboard copy failed, falling back to execCommand', error);
    return copyWithExecCommand(text);
  }
}

function App() {
  const [view, setView] = useState('all');
  const [videos, setVideos] = useState([]);
  const [playlists, setPlaylists] = useState([]);
  const [playlistVideos, setPlaylistVideos] = useState([]);
  const [selectedPlaylist, setSelectedPlaylist] = useState(null);
  const [selectedVideo, setSelectedVideo] = useState(null);
  const [transcriptBlocks, setTranscriptBlocks] = useState([]);
  const [videoStartTime, setVideoStartTime] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [showSearch, setShowSearch] = useState(false);
  const [skip, setSkip] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [copyMessage, setCopyMessage] = useState('');
  const [language, setLanguage] = useState(localStorage.getItem('language') || 'ru');
  const listRef = useRef(null);
  const sentinelRef = useRef(null);
  const videoRef = useRef(null);

  useEffect(() => {
    localStorage.setItem('language', language);
  }, [language]);

  useEffect(() => {
    const { video, playlist, t } = getUrlParams();

    if (playlist) {
      fetchPlaylists().then(() => {
        fetchPlaylistDetails(playlist).then(() => {
          if (video) {
            openVideoById(video, t || 0);
          }
        });
      });
      return;
    }

    fetchNextVideos();
    fetchPlaylists();

    if (video) {
      openVideoById(video, t || 0);
    }
  }, []);

  useEffect(() => {
    if (!copyMessage) return;
    const timeout = setTimeout(() => setCopyMessage(''), 2000);
    return () => clearTimeout(timeout);
  }, [copyMessage]);

  useEffect(() => {
    if (view !== 'all' || !hasMore) return;
    const container = listRef.current;
    const anchor = sentinelRef.current;
    if (!container || !anchor) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !isLoading && hasMore) {
          fetchNextVideos();
        }
      },
      {
        root: container,
        rootMargin: '0px 0px 200px 0px',
        threshold: 0.1
      }
    );

    observer.observe(anchor);
    return () => observer.disconnect();
  }, [view, hasMore, isLoading, videos]);

  const fetchNextVideos = async () => {
    if (isLoading || !hasMore || view !== 'all') return;
    setIsLoading(true);

    try {
      const response = await fetch(`${API_BASE}/videos/?skip=${skip}&limit=${PAGE_SIZE}`);
      const newVideos = await response.json();
      if (!Array.isArray(newVideos)) {
        throw new Error('Unexpected response while loading videos');
      }

      setVideos((current) => [...current, ...newVideos]);
      setSkip((current) => current + newVideos.length);
      if (newVideos.length < PAGE_SIZE) {
        setHasMore(false);
      }
    } catch (error) {
      console.error('Error loading videos:', error);
      setHasMore(false);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchPlaylists = async () => {
    try {
      const response = await fetch(`${API_BASE}/playlists/`);
      const data = await response.json();
      setPlaylists(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Error loading playlists:', error);
    }
  };

  const fetchPlaylistDetails = async (playlistId) => {
    try {
      const response = await fetch(`${API_BASE}/playlists/${playlistId}`);
      const playlist = await response.json();
      const videos = Array.isArray(playlist.videos) ? playlist.videos : [];
      setSelectedPlaylist(playlist);
      setPlaylistVideos(videos);
      setView('playlist');
      setShowSearch(false);
      if (videos.length > 0) {
        await openVideo(videos[0], 0);
      }
      return playlist;
    } catch (error) {
      console.error('Error loading playlist:', error);
      return null;
    }
  };

  const fetchVideoById = async (videoId) => {
    try {
      const response = await fetch(`${API_BASE}/videos/${videoId}`);
      return await response.json();
    } catch (error) {
      console.error('Error loading video details:', error);
      return null;
    }
  };

  const openVideoById = async (videoId, startTime = 0) => {
    const video = await fetchVideoById(videoId);
    if (video) {
      openVideo(video, startTime);
    }
  };

  const openVideo = async (video, startTime = 0) => {
    let data = video;
    if (!video.filepath || !video.transcription) {
      const fetched = await fetchVideoById(video.id);
      if (fetched) data = fetched;
    }
    setSelectedVideo(data);
    setTranscriptBlocks(parseTranscription(data.transcription));
    setVideoStartTime(startTime);
  };

  const handleTranscriptClick = (timestamp) => {
    if (!videoRef.current || timestamp == null) return;
    videoRef.current.currentTime = timestamp;
    videoRef.current.play();
  };

  const handleVideoEnded = async () => {
    if (!selectedPlaylist || playlistVideos.length === 0 || !selectedVideo) return;
    const currentIndex = playlistVideos.findIndex((item) => item.id === selectedVideo.id);
    if (currentIndex === -1) return;
    const nextVideo = playlistVideos[currentIndex + 1];
    if (!nextVideo) return;
    await openVideo(nextVideo, 0);
  };

  const closeModal = () => {
    setSelectedVideo(null);
    setVideoStartTime(0);
  };

  const handleCopy = async (text, message) => {
    if (!text) return;
    const success = await copyToClipboard(text);
    setCopyMessage(success ? message : 'Copy failed.');
  };

  const handleShareVideo = async () => {
    if (!selectedVideo) return;
    const currentTime = videoRef.current ? Math.floor(videoRef.current.currentTime) : videoStartTime || 0;
    const shareUrl = generateVideoShareLink(selectedVideo.id, currentTime);
    await handleCopy(shareUrl, t('messages.copySuccess', {}, language));
  };

  const handleSharePlaylist = async () => {
    if (!selectedPlaylist) return;
    const shareUrl = generatePlaylistShareLink(selectedPlaylist.id);
    await handleCopy(shareUrl, t('messages.copySuccess', {}, language));
  };

  const handleSearch = async (event) => {
    event.preventDefault();
    const query = searchQuery.trim();
    if (!query) {
      setSearchResults([]);
      setShowSearch(false);
      return;
    }

    try {
      const response = await fetch(`${API_BASE}/search/?query=${encodeURIComponent(query)}`);
      const results = await response.json();
      setSearchResults(Array.isArray(results) ? results : []);
      setShowSearch(true);
      setView('all');
    } catch (error) {
      console.error('Search error:', error);
      setSearchResults([]);
      setShowSearch(true);
    }
  };

  const selectView = (mode) => {
    setShowSearch(false);
    if (mode === 'all') {
      setView('all');
      return;
    }
    setView('playlists');
  };

  const clearSearch = () => {
    setSearchQuery('');
    setSearchResults([]);
    setShowSearch(false);
  };

  const activeVideos = view === 'playlist' ? playlistVideos : videos;
  const isPlaylistView = view === 'playlists';

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="panel-top">
          <div className="brand-row">
            <div>
              <div className="brand">LAN-FLIX</div>
              <p className="panel-label">{t('section.videosPlaylists', {}, language)}</p>
            </div>
            <div className="language-switcher">
              <button
                type="button"
                className={language === 'ru' ? 'lang-btn active' : 'lang-btn'}
                onClick={() => setLanguage('ru')}
              >
                {t('buttons.russian', {}, language)}
              </button>
              <button
                type="button"
                className={language === 'en' ? 'lang-btn active' : 'lang-btn'}
                onClick={() => setLanguage('en')}
              >
                {t('buttons.english', {}, language)}
              </button>
            </div>
          </div>
          <button className="toggle-btn" onClick={() => selectView(view === 'playlists' ? 'all' : 'playlists')}>
            {view === 'playlists' ? t('tabs.allVideos', {}, language) : t('tabs.myLists', {}, language)}
          </button>
        </div>

        <div className="sidebar-tabs">
          <button className={`tab-button ${view === 'all' ? 'active' : ''}`} onClick={() => selectView('all')}>
            {t('tabs.allVideos', {}, language)}
          </button>
          <button className={`tab-button ${view === 'playlists' ? 'active' : ''}`} onClick={() => selectView('playlists')}>
            {t('tabs.myLists', {}, language)}
          </button>
        </div>

        <div className="sidebar-content">
          {view === 'playlists' ? (
            <div className="playlist-grid">
              {playlists.length === 0 ? (
                <div className="empty-state">{t('empty.noPlaylists', {}, language)}</div>
              ) : (
                playlists.map((playlist) => (
                  <button
                    key={playlist.id}
                    className="playlist-item"
                    type="button"
                    onClick={() => fetchPlaylistDetails(playlist.id)}
                  >
                    <div className="playlist-item-icon">📁</div>
                    <div>
                      <div className="playlist-item-title">{playlist.name}</div>
                      <div className="playlist-item-subtitle">{t('playlist.videosCount', { count: playlist.video_count ?? 0 }, language)}</div>
                    </div>
                  </button>
                ))
              )}
            </div>
          ) : (
            <div className="video-list" ref={listRef}>
              {view === 'playlist' && selectedPlaylist ? (
                <div className="playlist-detail-header">
                  <div>
                    <div className="playlist-title">{selectedPlaylist.name}</div>
                    <div className="playlist-subtitle">{t('playlist.videosCount', { count: playlistVideos.length }, language)}</div>
                  </div>
                  <button type="button" className="share-button" onClick={handleSharePlaylist}>
                    {t('buttons.sharePlaylist', {}, language)}
                  </button>
                </div>
              ) : null}
              {activeVideos.length === 0 && !isLoading ? (
                <div className="empty-state">{t('empty.noVideos', {}, language)}</div>
              ) : (
                activeVideos.map((video) => (
                  <VideoCard key={video.id} item={video} onClick={openVideo} />
                ))
              )}
              <div ref={sentinelRef} className="list-sentinel">
                {isLoading ? t('messages.loading', {}, language) : hasMore && t('messages.loadingMore', {}, language)}
              </div>
            </div>
          )}
        </div>
      </aside>

      <main className="main-panel">
        <header className="main-header">
          <div>
            <h1>{t('hero.title', {}, language)}</h1>
            <p>{t('hero.description', {}, language)}</p>
          </div>

          <form className="search-form" onSubmit={handleSearch}>
            <input
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder={t('hero.search.placeholder', {}, language)}
              aria-label={t('hero.search.placeholder', {}, language)}
            />
            <button type="submit">{t('buttons.search', {}, language)}</button>
            {showSearch && (
              <button type="button" className="clear-button" onClick={clearSearch}>
                {t('buttons.clear', {}, language)}
              </button>
            )}
          </form>
        </header>

        {showSearch ? (
          <section className="search-results">
            <div className="search-results-header">
              <h2>{t('search.results', {}, language)}</h2>
              <span>{searchResults.length}{' '}{t('search.results', {}, language)}</span>
            </div>
            <div className="search-grid">
              {searchResults.length === 0 ? (
                <div className="empty-state">{t('empty.noMatching', {}, language)}</div>
              ) : (
                searchResults.map((result) => (
                  <button
                    key={result.id}
                    type="button"
                    className="search-result-card"
                    onClick={() => openVideo(result, extractTimestamp(result.snippet) || 0)}
                  >
                    <div className="search-result-thumb">🎬</div>
                    <div className="search-result-copy">
                      <div className="search-result-title">{result.title}</div>
                      {result.snippet ? <div className="search-result-snippet">{result.snippet}</div> : null}
                    </div>
                  </button>
                ))
              )}
            </div>
          </section>
        ) : (
          <section className="hero-panel">
            <div className="hero-card">
              <h2>{t('hero.title', {}, language)}</h2>
              <p>{t('hero.description', {}, language)}</p>
            </div>
          </section>
        )}
      </main>

      {selectedVideo ? (
        <div className="modal-overlay" onClick={closeModal}>
          <div className="modal-window" onClick={(event) => event.stopPropagation()}>
            <div className="modal-body">
              <div className="modal-video-column">
                <div className="modal-close-row">
                  <button className="modal-close" onClick={closeModal} aria-label="Close video modal">
                    ×
                  </button>
                </div>
                <div className="modal-player">
                  <video
                    key={selectedVideo.id}
                    ref={videoRef}
                    controls
                    autoPlay={view === 'playlist' && !!selectedPlaylist}
                    src={`${API_BASE}/videos/${selectedVideo.id}/stream`}
                    preload="metadata"
                    onLoadedMetadata={() => {
                      if (videoRef.current && videoStartTime && !isNaN(videoStartTime)) {
                        videoRef.current.currentTime = videoStartTime;
                      }
                    }}
                    onEnded={handleVideoEnded}
                  >
                    {selectedVideo.filepath ? (
                      <track
                        default
                        kind="subtitles"
                        src={buildSubtitleUrl(selectedVideo.filepath)}
                        srcLang="ru"
                        label="Русский"
                      />
                    ) : null}
                    Your browser does not support the video tag.
                  </video>
                </div>
                <div className="video-player-footer">
                  <div className="video-player-title">{selectedVideo.title}</div>
                  <button type="button" className="share-button" onClick={handleShareVideo}>
                    {t('buttons.shareVideo', {}, language)}
                  </button>
                </div>
                {copyMessage ? <div className="copy-feedback">{copyMessage}</div> : null}
              </div>
              <div className="modal-info">                
                {selectedVideo.transcription ? (
                  <div className="transcript-section">
                    
                    <div className="transcript-list">
                      {transcriptBlocks.length === 0 ? (
                        <div className="empty-state">{t('empty.noTranscript', {}, language)}</div>
                      ) : (
                        transcriptBlocks.map(({ timestamp, text }, index) => (
                          <button
                            key={index}
                            type="button"
                            className="transcript-item"
                            onClick={() => handleTranscriptClick(timestamp)}
                          >
                            <span className="transcript-text">
                              {timestamp != null ? (
                                <span className="transcript-time">{formatTime(timestamp)}</span>
                              ) : null}
                              {text.replace(/^\d{1,2}:\d{2}(?::\d{2})?\s+/, '')}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="modal-text">{t('empty.noSubtitles', {}, language)}</div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default App;
