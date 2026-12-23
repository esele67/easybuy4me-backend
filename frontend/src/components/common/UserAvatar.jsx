import { useState } from "react";

// The one avatar used everywhere: shows the user's profile picture, or the
// initials passed as children when there is no picture (or it fails to load).
// `className` sets the size, colour and text style, exactly as before.
export default function UserAvatar({ user, className = "", alt = "", children }) {
  const url = user?.profile_picture_url;
  const [failedUrl, setFailedUrl] = useState(null);

  return (
    <span className={`overflow-hidden ${className}`}>
      {url && url !== failedUrl ? (
        <img
          src={url}
          alt={alt}
          onError={() => setFailedUrl(url)}
          className="h-full w-full object-cover"
        />
      ) : (
        children
      )}
    </span>
  );
}