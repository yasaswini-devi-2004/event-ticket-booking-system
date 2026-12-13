import { useState } from 'react';

export default function EventPoster({ eventName, posterUrl, loading = 'lazy' }) {
  const [failedUrl, setFailedUrl] = useState(null);
  const hasPoster = typeof posterUrl === 'string' && posterUrl.trim() !== '';

  return (
    <div className="user-event-card__poster-frame">
      {hasPoster && failedUrl !== posterUrl ? (
        <img
          alt={`${eventName} poster`}
          className="user-event-card__poster"
          height="600"
          loading={loading}
          onError={() => setFailedUrl(posterUrl)}
          src={posterUrl}
          width="400"
        />
      ) : (
        <div
          aria-label={`Poster unavailable for ${eventName}`}
          className="user-event-card__poster-fallback"
          role="img"
        >
          <span className="user-event-card__fallback-label" aria-hidden="true">
            DISCOVER SOMETHING NEW
          </span>
          <svg
            aria-hidden="true"
            className="user-event-card__fallback-art"
            fill="none"
            viewBox="0 0 160 160"
          >
            <circle cx="80" cy="80" r="63" stroke="currentColor" strokeOpacity=".2" />
            <circle cx="80" cy="80" r="48" stroke="currentColor" strokeOpacity=".3" />
            <path
              d="M47 61a7 7 0 0 1 7-7h52a7 7 0 0 1 7 7v9a10 10 0 0 0 0 20v9a7 7 0 0 1-7 7H54a7 7 0 0 1-7-7v-9a10 10 0 0 0 0-20v-9Z"
              fill="currentColor"
              fillOpacity=".14"
              stroke="currentColor"
              strokeWidth="2"
            />
            <path d="M80 66v28M69 80h22" stroke="currentColor" strokeLinecap="round" strokeWidth="3" />
            <path d="m125 28 2 6 6 2-6 2-2 6-2-6-6-2 6-2 2-6Zm-91 74 1.5 4.5L40 108l-4.5 1.5L34 114l-1.5-4.5L28 108l4.5-1.5L34 102Z" fill="currentColor" />
          </svg>
          <span className="user-event-card__fallback-copy" aria-hidden="true">
            Poster coming soon
          </span>
        </div>
      )}
    </div>
  );
}
