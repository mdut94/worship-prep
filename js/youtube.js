// Wrapper around YouTube's official IFrame Player API:
// play/pause, speed control and A–B section looping for learning parts by ear.

let apiPromise = null;

function loadApi() {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev && prev(); resolve(window.YT); };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { apiPromise = null; reject(new Error('Could not load YouTube (are you offline?)')); };
    document.head.appendChild(s);
  });
  return apiPromise;
}

export class LoopPlayer {
  /** el: element to replace with the player; onState: callback for UI refresh */
  constructor(el, videoId, onState) {
    this.el = el;
    this.videoId = videoId;
    this.onState = onState || (() => {});
    this.player = null;
    this.loopA = null;
    this.loopB = null;
    this.looping = false;
    this._poll = null;
    this.onEnded = null;
  }

  async init() {
    const YT = await loadApi();
    await new Promise((resolve) => {
      this.player = new YT.Player(this.el, {
        videoId: this.videoId,
        playerVars: { playsinline: 1, rel: 0, modestbranding: 1 },
        events: {
          onReady: () => resolve(),
          onStateChange: (e) => {
            if (e.data === 0 && this.onEnded) this.onEnded(); // 0 = ended
            this.onState();
          },
        },
      });
    });
    this._poll = setInterval(() => this._checkLoop(), 100);
  }

  destroy() {
    clearInterval(this._poll);
    try { this.player && this.player.destroy(); } catch { /* ignore */ }
    this.player = null;
  }

  /** Switch to another video in the same player (keeps autoplay permission on phones). */
  load(videoId, autoplay = true) {
    this.videoId = videoId;
    this.loopA = this.loopB = null;
    this.looping = false;
    if (!this.player) return;
    if (autoplay) this.player.loadVideoById(videoId); else this.player.cueVideoById(videoId);
  }

  isPlaying() { return !!this.player && this.player.getPlayerState() === 1; }
  togglePlay() {
    if (!this.player) return;
    if (this.isPlaying()) this.player.pauseVideo(); else this.player.playVideo();
  }

  time() { return this.player ? this.player.getCurrentTime() : 0; }
  rates() { return this.player ? this.player.getAvailablePlaybackRates() : [1]; }
  setRate(r) { this.player && this.player.setPlaybackRate(r); }
  rate() { return this.player ? this.player.getPlaybackRate() : 1; }
  seek(t) { this.player && this.player.seekTo(Math.max(0, t), true); }
  nudge(sec) { this.seek(this.time() + sec); }

  setA() { this.loopA = this.time(); if (this.loopB !== null && this.loopB <= this.loopA) this.loopB = null; this.onState(); }
  setB() { this.loopB = this.time(); if (this.loopA !== null && this.loopB <= this.loopA) this.loopA = null; this.onState(); }
  clearLoop() { this.loopA = this.loopB = null; this.looping = false; this.onState(); }
  toggleLoop() {
    if (this.loopA === null || this.loopB === null) return false;
    this.looping = !this.looping;
    if (this.looping) this.seek(this.loopA);
    this.onState();
    return this.looping;
  }

  _checkLoop() {
    if (!this.looping || this.loopA === null || this.loopB === null || !this.player) return;
    if (this.time() >= this.loopB || this.time() < this.loopA - 1) this.seek(this.loopA);
  }
}

export function fmtTime(sec) {
  if (sec === null || sec === undefined) return '--:--';
  const s = Math.max(0, Math.floor(sec));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
