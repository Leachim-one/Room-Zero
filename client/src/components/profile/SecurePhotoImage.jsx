import React, { useEffect, useState } from 'react';
import api from '../../api/axios';

/**
 * Fetches auth-gated private photos via axios (sending httpOnly cookies to backend)
 * and renders via a transient blob URL with automatic objectURL cleanup.
 */
export default function SecurePhotoImage({ src, alt = '', className = '', style, ...rest }) {
  const [blobUrl, setBlobUrl] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let createdUrl = null;

    if (!src) {
      setBlobUrl(null);
      setFailed(false);
      return () => {};
    }

    if (src.startsWith('blob:') || src.startsWith('data:')) {
      setBlobUrl(src);
      setFailed(false);
      return () => {};
    }

    const controller = new AbortController();
    const requestPath = src.startsWith('/api/v1') ? src.replace(/^\/api\/v1/, '') : src;

    setFailed(false);
    api
      .get(requestPath, {
        responseType: 'blob',
        signal: controller.signal,
      })
      .then((res) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(res.data);
        setBlobUrl(createdUrl);
      })
      .catch((err) => {
        if (!active || err?.code === 'ERR_CANCELED' || err?.name === 'CanceledError') return;
        setFailed(true);
      });

    return () => {
      active = false;
      controller.abort();
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [src]);

  if (failed) {
    return (
      <div
        className={`flex items-center justify-center bg-slate-200 dark:bg-slate-800 text-xs text-slate-500 dark:text-slate-400 ${className}`}
        style={style}
      >
        Unavailable
      </div>
    );
  }

  if (!blobUrl) {
    return (
      <div
        className={`animate-pulse bg-slate-200 dark:bg-slate-800 ${className}`}
        style={style}
        aria-label={alt}
      />
    );
  }

  return <img src={blobUrl} alt={alt} className={className} style={style} {...rest} />;
}
