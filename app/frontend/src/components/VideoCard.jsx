function VideoCard({ item, onClick }) {
  return (
    <button type="button" className="video-card" onClick={() => onClick(item)}>
      <div className="video-card-thumb">🎬</div>
      <div className="video-card-details">
        <div className="video-card-title">{item.title}</div>
        {item.duration ? <div className="video-card-meta">Duration: {item.duration}</div> : null}
      </div>
    </button>
  );
}

export default VideoCard;
