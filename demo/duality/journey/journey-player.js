(() => {
  "use strict";
  const video = document.querySelector("#player");
  const chapters = document.querySelector("#chapters");
  const manifest = new URL("stream.m3u8", document.baseURI).href;
  const fromLink = Number(new URLSearchParams(location.search).get("t"));
  let pending = Number.isFinite(fromLink) && fromLink > 0 ? fromLink : null;
  let wantsPlayback = false;
  let engine;
  let fileFallback = false;
  let mediaRecoveries = 0;

  function applyPending() {
    if (pending === null || video.readyState < 1 || !Number.isFinite(video.duration)) return;
    const target = Math.min(pending, Math.max(0, video.duration - 0.1));
    pending = null;
    video.currentTime = target;
  }
  video.addEventListener("loadedmetadata", applyPending);
  video.addEventListener("durationchange", applyPending);
  chapters.addEventListener("change", () => {
    pending = Number(chapters.value);
    wantsPlayback = true;
    applyPending();
    video.play().catch(() => {});
  });
  video.addEventListener("timeupdate", () => {
    if (video.seeking || pending !== null || document.activeElement === chapters) return;
    for (let i = chapters.length - 1; i >= 0; i--) {
      if (Number(chapters.options[i].value) <= video.currentTime + 0.001) {
        chapters.selectedIndex = i;
        break;
      }
    }
  });
  function playFile() {
    if (fileFallback) return;
    const resume = wantsPlayback || !video.paused;
    if (pending === null && video.currentTime > 0) pending = video.currentTime;
    fileFallback = true;
    if (engine) engine.destroy();
    document.querySelector("#quality-label").hidden = true;
    video.src = video.dataset.file;
    if (resume) video.play().catch(() => {});
  }
  if (window.Hls && Hls.isSupported()) {
    engine = new Hls({ startPosition: pending === null ? -1 : pending, abrEwmaDefaultEstimate: 185000, maxBufferLength: 20, backBufferLength: 12 });
    const quality = document.querySelector("#quality");
    engine.on(Hls.Events.MANIFEST_PARSED, () => {
      engine.levels.forEach((level, index) => quality.add(new Option(level.height + "p", index)));
      document.querySelector("#quality-label").hidden = false;
    });
    engine.on(Hls.Events.LEVEL_SWITCHED, (_, {level}) => {
      quality.options[0].text = "自动（" + engine.levels[level].height + "p）";
    });
    quality.addEventListener("change", () => { engine.currentLevel = Number(quality.value); });
    engine.on(Hls.Events.ERROR, (_, data) => {
      if (!data.fatal) return;
      if (data.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRecoveries++ === 0) {
        engine.recoverMediaError();
      } else {
        playFile();
      }
    });
    engine.loadSource(manifest);
    engine.attachMedia(video);
  } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
    video.addEventListener("error", playFile, { once: true });
    video.src = manifest;
  } else {
    playFile();
  }
})();

