// Look up a YouTube video's title and channel, then split it into song title + artist.
// Uses YouTube's public oEmbed endpoint (no API key), with noembed.com as a fallback.

import { youtubeId } from './chords.js';

export async function fetchVideoInfo(url) {
  const id = youtubeId(url);
  if (!id) throw new Error('Not a YouTube link');
  const watch = `https://www.youtube.com/watch?v=${id}`;
  const sources = [
    `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watch)}`,
    `https://noembed.com/embed?url=${encodeURIComponent(watch)}`,
  ];
  let lastErr = null;
  for (const src of sources) {
    try {
      const res = await fetch(src);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.error || !data.title) throw new Error(data.error || 'No title');
      return { videoTitle: data.title, channel: data.author_name || '' };
    } catch (e) {
      lastErr = e;
    }
  }
  throw new Error('Could not fetch video details (' + (lastErr ? lastErr.message : 'offline?') + ')');
}

// Words in brackets that describe the video, not the song.
const NOISE = /\s*[([{][^)\]}]*\b(official|video|audio|lyrics?|lyric video|visuali[sz]er|live|hd|4k|music video|performance|session|cover|feat\.?|ft\.?)\b[^)\]}]*[)\]}]/gi;
const TRAILING_NOISE = /\s*[-|–—]\s*(official|lyric|lyrics|live|music)\b.*$/i;

const FEAT = /\s+(feat\.?|ft\.?|featuring)\s+.*$/i;

function cleanTitle(s) {
  return s.replace(NOISE, '').replace(FEAT, '').replace(TRAILING_NOISE, '').replace(/\s{2,}/g, ' ').replace(/^["'“]|["'”]$/g, '').trim();
}

function cleanChannel(s) {
  return (s || '').replace(/\s*-\s*Topic$/i, '').replace(/VEVO$/i, '').replace(/\s*(official|music|tv)$/i, '').trim();
}

/**
 * Turn "Artist - Song (Official Video)" into { title: "Song", artist: "Artist" }.
 * If there's no separator, the whole title is the song and the channel is the artist.
 */
export function splitVideoTitle(videoTitle, channel) {
  const raw = (videoTitle || '').trim();
  const ch = cleanChannel(channel);
  // Separators people use: " - ", " – ", " — ", " | "
  const parts = raw.split(/\s+[-–—|]\s+/);
  if (parts.length >= 2) {
    let [a, ...rest] = parts;
    let b = rest.join(' - ');
    // "Song | Artist" is sometimes the other way round: if the second part matches the channel, swap.
    const norm = (x) => (x || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const isChannel = (x) => {
      const n = norm(cleanTitle(x));
      return n.length > 2 && [norm(channel), norm(ch)].some((c) => c && (c.includes(n) || n.includes(c)));
    };
    if (isChannel(b) && !isChannel(a)) {
      [a, b] = [b, a];
    }
    const title = cleanTitle(b);
    const artist = cleanTitle(a);
    if (title && artist) return { title, artist };
  }
  return { title: cleanTitle(raw), artist: ch };
}
