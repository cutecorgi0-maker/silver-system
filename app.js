(() => {
  "use strict";

  const $ = (selector) => document.querySelector(selector);
  const video = $("#source-video");
  const canvas = $("#preview-canvas");
  const context = canvas.getContext("2d");
  const stage = $("#preview-stage");
  const fileInput = $("#video-file");
  const trimOverlay = $("#trim-overlay");
  const state = {
    url: null,
    fileName: "",
    duration: 0,
    trimStart: 0,
    trimEnd: 0,
    filter: "none",
    brightness: 100,
    contrast: 100,
    saturation: 100,
    title: "",
    titleStyle: "bold",
    titlePosition: "bottom",
    toastTimer: null,
    renderFrame: 0,
    draggingTrim: null,
    textVideo: null,
    textVideoPlaying: false,
  };

  const filterAdjustments = {
    none: [100, 100, 100],
    cinematic: [88, 112, 82],
    bw: [100, 108, 0],
    warm: [105, 104, 120],
    vivid: [105, 108, 155],
    fade: [110, 82, 72],
  };

  function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
    const minutes = Math.floor(seconds / 60);
    const remaining = Math.floor(seconds % 60);
    return `${String(minutes).padStart(2, "0")}:${String(remaining).padStart(2, "0")}`;
  }

  function showToast(message, isError = false) {
    const toast = $("#toast");
    toast.textContent = message;
    toast.classList.toggle("error", isError);
    toast.classList.add("visible");
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => toast.classList.remove("visible"), 3000);
  }

  function markUnsaved() {
    $("#save-status").textContent = "Unsaved changes";
    clearTimeout(markUnsaved.timer);
    markUnsaved.timer = setTimeout(() => {
      $("#save-status").textContent = "All changes saved";
    }, 1400);
  }

  function applyCanvasFilter() {
    const [brightness, contrast, saturation] = filterAdjustments[state.filter];
    const actualBrightness = brightness * state.brightness / 100;
    const actualContrast = contrast * state.contrast / 100;
    const actualSaturation = saturation * state.saturation / 100;
    return `brightness(${actualBrightness}%) contrast(${actualContrast}%) saturate(${actualSaturation}%)`;
  }

  function updateCaption() {
    const caption = $("#preview-caption");
    caption.textContent = state.title;
    caption.className = "preview-caption";
    if (!state.title) return;
    caption.classList.add(state.titleStyle, `position-${state.titlePosition}`);
  }

  function drawPreview() {
    if (state.textVideo) {
      drawTextVideo();
      if (state.textVideoPlaying) state.renderFrame = requestAnimationFrame(drawPreview);
      return;
    }
    if (!video.videoWidth || !video.videoHeight || !canvas.width || !canvas.height) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.filter = applyCanvasFilter();
    const scale = Math.min(canvas.width / video.videoWidth, canvas.height / video.videoHeight);
    const width = video.videoWidth * scale;
    const height = video.videoHeight * scale;
    context.drawImage(video, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
    context.filter = "none";
    drawTitle();
    if (video.requestVideoFrameCallback) {
      state.renderFrame = video.requestVideoFrameCallback(drawPreview);
    } else {
      state.renderFrame = requestAnimationFrame(drawPreview);
    }
  }

  function drawTextVideo() {
    const clip = state.textVideo;
    if (!clip) return;
    const now = performance.now();
    if (state.textVideoPlaying && clip.lastFrameTime) clip.currentTime += ((now - clip.lastFrameTime) / 1000) * (clip.playbackRate || 1);
    clip.lastFrameTime = now;
    if (clip.currentTime >= state.trimEnd && state.textVideoPlaying) {
      clip.currentTime = state.trimStart;
      state.textVideoPlaying = false;
      $("#play-icon").textContent = "▶";
      $("#play-button").setAttribute("aria-label", "Play video");
    }

    const progress = clip.currentTime / clip.duration;
    const eased = progress * progress * (3 - 2 * progress);
    const palette = clip.style === "vibrant"
      ? ["#ef476f", "#7b2cbf", "#3a86ff"]
      : clip.style === "paper"
        ? ["#d9cfc1", "#a8a08f", "#5d594f"]
        : clip.style === "minimal"
          ? ["#20221f", "#3b4036", "#a8b08f"]
          : ["#101827", "#26354b", "#c59662"];

    const gradient = context.createLinearGradient(0, 0, canvas.width, canvas.height);
    gradient.addColorStop(0, palette[0]);
    gradient.addColorStop(0.55, palette[1]);
    gradient.addColorStop(1, palette[2]);
    context.fillStyle = gradient;
    context.fillRect(0, 0, canvas.width, canvas.height);

    context.save();
    context.globalAlpha = clip.style === "paper" ? 0.12 : 0.22;
    const shift = (eased - 0.5) * canvas.width * 0.12;
    for (let i = 0; i < 7; i += 1) {
      const radius = canvas.width * (0.12 + i * 0.035);
      context.beginPath();
      context.arc(canvas.width * (0.72 + i * 0.018) + shift, canvas.height * (0.25 + (i % 3) * 0.22), radius, 0, Math.PI * 2);
      context.fillStyle = i % 2 ? palette[2] : palette[0];
      context.fill();
    }
    context.restore();

    const overlay = context.createRadialGradient(canvas.width * 0.5, canvas.height * 0.42, canvas.width * 0.05, canvas.width * 0.5, canvas.height * 0.42, canvas.width * 0.75);
    overlay.addColorStop(0, "rgba(255,255,255,.12)");
    overlay.addColorStop(1, "rgba(0,0,0,.52)");
    context.fillStyle = overlay;
    context.fillRect(0, 0, canvas.width, canvas.height);

    const maxWidth = canvas.width * 0.82;
    const fontSize = clip.style === "minimal" ? canvas.width * 0.055 : canvas.width * 0.068;
    context.save();
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillStyle = "#fff";
    context.shadowColor = "rgba(0,0,0,.5)";
    context.shadowBlur = fontSize * 0.18;
    context.font = `${clip.style === "paper" ? "600" : "700"} ${fontSize}px ${clip.style === "paper" ? "Georgia" : "Space Grotesk, sans-serif"}`;
    const words = clip.prompt.split(/\s+/).slice(0, 18);
    const lines = [];
    let line = "";
    words.forEach((word) => {
      const candidate = line ? `${line} ${word}` : word;
      if (line && context.measureText(candidate).width > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    });
    if (line) lines.push(line);
    const lineHeight = fontSize * 1.12;
    const reveal = Math.min(1, clip.currentTime / 0.8);
    context.globalAlpha = reveal;
    const centerY = canvas.height * 0.5;
    lines.forEach((text, index) => {
      context.fillText(text, canvas.width / 2, centerY + (index - (lines.length - 1) / 2) * lineHeight, maxWidth);
    });
    context.restore();

    $("#playhead").style.left = `${(clip.currentTime / clip.duration) * 100}%`;
    $("#current-time").textContent = formatTime(clip.currentTime);
  }

  function drawTitle() {
    if (!state.title) return;
    const fontSize = Math.max(20, canvas.width * 0.055);
    const maxWidth = canvas.width * 0.84;
    const family = state.titleStyle === "serif" ? "Georgia, serif" : state.titleStyle === "minimal" ? '"DM Sans", sans-serif' : '"Space Grotesk", sans-serif';
    const weight = state.titleStyle === "minimal" ? 500 : 700;
    context.save();
    context.font = `${weight} ${fontSize}px ${family}`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillStyle = "#fff";
    context.shadowColor = "#000";
    context.shadowBlur = fontSize * 0.35;
    context.shadowOffsetY = fontSize * 0.06;

    const lines = [];
    let line = "";
    for (const word of state.title.split(/\s+/)) {
      const candidate = line ? `${line} ${word}` : word;
      if (line && context.measureText(candidate).width > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    if (line) lines.push(line);

    const lineHeight = fontSize * 1.15;
    const blockHeight = lines.length * lineHeight;
    const position = state.titlePosition === "top"
      ? canvas.height * 0.12 + blockHeight / 2
      : state.titlePosition === "center"
        ? canvas.height / 2
        : canvas.height * 0.88 - blockHeight / 2;
    lines.forEach((text, index) => {
      context.fillText(text, canvas.width / 2, position + (index - (lines.length - 1) / 2) * lineHeight, maxWidth);
    });
    context.restore();
  }

  function updateTimeline() {
    const duration = state.duration;
    if (!duration) return;
    const start = (state.trimStart / duration) * 100;
    const end = (state.trimEnd / duration) * 100;
    trimOverlay.style.left = `${start}%`;
    trimOverlay.style.right = `${100 - end}%`;
    $("#playhead").style.left = `${(video.currentTime / duration) * 100}%`;
    $("#current-time").textContent = formatTime(video.currentTime);
    $("#trim-start-label").textContent = formatTime(state.trimStart);
    $("#trim-end-label").textContent = formatTime(state.trimEnd);
    $("#total-time").textContent = formatTime(duration);
  }

  function buildRuler() {
    const ruler = $("#ruler-ticks");
    ruler.replaceChildren();
    const duration = state.duration;
    const count = Math.min(7, Math.floor(duration / 5));
    const marks = new Set([0, duration]);
    if (count > 0) {
      for (let i = 1; i < count; i += 1) marks.add(Math.round((duration * i) / count));
    }
    [...marks].sort((a, b) => a - b).forEach((time) => {
      const tick = document.createElement("span");
      tick.className = "ruler-tick";
      tick.style.left = `${(time / duration) * 100}%`;
      tick.textContent = formatTime(time);
      ruler.append(tick);
    });
  }

  function setFilter(filter) {
    if (!(filter in filterAdjustments)) return;
    state.filter = filter;
    [state.brightness, state.contrast, state.saturation] = filterAdjustments[filter];
    $("#brightness-slider").value = state.brightness;
    $("#contrast-slider").value = state.contrast;
    $("#saturation-slider").value = state.saturation;
    updateAdjustmentLabels();
    document.querySelectorAll(".filter-card").forEach((card) => {
      card.classList.toggle("selected", card.dataset.filter === filter);
    });
    markUnsaved();
  }

  function updateAdjustmentLabels() {
    $("#brightness-value").textContent = `${state.brightness}%`;
    $("#contrast-value").textContent = `${state.contrast}%`;
    $("#saturation-value").textContent = `${state.saturation}%`;
  }

  function applyPrompt(rawPrompt) {
    const prompt = rawPrompt.trim();
    if (!prompt) {
      showToast("Type an edit idea first.", true);
      return;
    }
    const lower = prompt.toLowerCase();
    let changes = [];

    if (/cinema|moody|film|movie/.test(lower)) {
      setFilter("cinematic");
      changes.push("cinematic color");
    } else if (/black.?and.?white|monochrome|grayscale/.test(lower)) {
      setFilter("bw");
      changes.push("black & white");
    } else if (/warm|golden/.test(lower)) {
      setFilter("warm");
      changes.push("warm color");
    } else if (/vivid|saturat|colorful|colourful/.test(lower)) {
      setFilter("vivid");
      changes.push("vivid color");
    } else if (/fade|soft/.test(lower)) {
      setFilter("fade");
      changes.push("faded color");
    } else if (/bright|lighten/.test(lower)) {
      setFilter("none");
      state.brightness = 118;
      state.contrast = 100;
      state.saturation = 125;
      $("#brightness-slider").value = state.brightness;
      $("#contrast-slider").value = state.contrast;
      $("#saturation-slider").value = state.saturation;
      updateAdjustmentLabels();
      markUnsaved();
      changes.push("brighter, more vivid color");
    } else if (/natural|original|reset/.test(lower)) {
      setFilter("none");
      changes.push("original color");
    }

    const titleMatch = prompt.match(/(?:title|caption|text)\s+(?:that\s+says\s+|saying\s+|reading\s+|:?\s*)["“]?(.+?)["”]?$/i);
    if (titleMatch && titleMatch[1]) {
      state.title = titleMatch[1].trim().replace(/[.!?]+$/, "");
      $("#title-input").value = state.title;
      $("#sample-title").textContent = state.title;
      updateCaption();
      changes.push("title");
    } else if (/add (?:a )?(?:title|caption)|add text/.test(lower)) {
      state.title = "Your story starts here";
      $("#title-input").value = state.title;
      $("#sample-title").textContent = state.title;
      updateCaption();
      changes.push("title");
    }

    if (/fast|pace|quick/.test(lower) && video.src) {
      video.playbackRate = 1.25;
      $("#speed-select").value = "1.25";
      changes.push("1.25× playback");
    } else if (/slow|dreamy/.test(lower) && video.src) {
      video.playbackRate = 0.75;
      $("#speed-select").value = "0.75";
      changes.push("0.75× playback");
    }

    if (/trim|shorter|quick cut/.test(lower) && state.duration > 0) {
      state.trimStart = 0;
      state.trimEnd = state.duration * 0.7;
      video.currentTime = 0;
      updateTimeline();
      changes.push("trimmed to the first 70%");
    }

    $("#prompt-input").value = "";
    if (changes.length) {
      showToast(`Applied ${changes.join(" + ")}.`);
    } else {
      showToast("Try a color look, a title, a trim, or a playback speed.", true);
    }
  }

  function setPanel(panelId) {
    document.querySelectorAll(".inspector-tab").forEach((tab) => {
      const active = tab.dataset.panel === panelId;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll(".panel-content").forEach((panel) => {
      const active = panel.id === panelId;
      panel.hidden = !active;
      panel.classList.toggle("active", active);
    });
  }

  function resizeCanvas() {
    if (!video.videoWidth || !video.videoHeight) return;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    $("#resolution-badge").textContent = `${video.videoWidth} × ${video.videoHeight}`;
    let widthRatio = video.videoWidth;
    let heightRatio = video.videoHeight;
    while (heightRatio) [widthRatio, heightRatio] = [heightRatio, widthRatio % heightRatio];
    $("#preview-size").textContent = `${video.videoWidth / widthRatio}:${video.videoHeight / widthRatio}`;
    cancelAnimationFrame(state.renderFrame);
    if (video.cancelVideoFrameCallback && state.renderFrame) {
      video.cancelVideoFrameCallback(state.renderFrame);
    }
    drawPreview();
  }

  function loadVideo(file) {
    if (!file || !file.type.startsWith("video/")) {
      showToast("Choose a supported video file.", true);
      return;
    }
    state.textVideo = null;
    state.textVideoPlaying = false;
    stage.querySelector(".empty-state").hidden = false;
    $("#text-video-creator").hidden = true;
    if (state.url) URL.revokeObjectURL(state.url);
    state.url = URL.createObjectURL(file);
    state.fileName = file.name.replace(/\.[^.]+$/, "");
    $("#project-name").textContent = state.fileName || "Untitled project";
    video.src = state.url;
    video.load();
    video.addEventListener("loadedmetadata", () => {
      state.duration = video.duration;
      state.trimStart = 0;
      state.trimEnd = state.duration;
      stage.classList.add("has-video");
      $("#play-button").disabled = false;
      $("#export-button").disabled = false;
      resizeCanvas();
      buildRuler();
      updateTimeline();
      markUnsaved();
      showToast("Video ready. Your edits stay on this device.");
    }, { once: true });
    video.addEventListener("error", () => showToast("This video could not be opened by your browser.", true), { once: true });
  }

  function openTextVideo() {
    stage.querySelector(".empty-state").hidden = true;
    $("#text-video-creator").hidden = false;
    $("#text-video-prompt").focus();
  }

  function closeTextVideo() {
    $("#text-video-creator").hidden = true;
    stage.querySelector(".empty-state").hidden = false;
  }

  function generateTextVideo() {
    const prompt = $("#text-video-prompt").value.trim();
    if (!prompt) {
    showToast("Describe the video you want to create.", true);
    $("#text-video-prompt").focus();
    return;
    }
    const duration = Number($("#text-video-duration").value);
    const ratio = $("#text-video-ratio").value;
    state.textVideo = {
    prompt,
    style: $("#text-video-style").value,
    duration,
    playbackRate: 1,
    currentTime: 0,
    lastFrameTime: null,
    };
    state.textVideoPlaying = false;
    state.duration = duration;
    state.trimStart = 0;
    state.trimEnd = duration;
    state.fileName = "text-video";
    $("#project-name").textContent = "Untitled text video";
    $("#text-video-creator").hidden = true;
    stage.classList.add("has-video");
    $("#play-button").disabled = false;
    $("#export-button").disabled = false;

    const ratios = { "16:9": [1280, 720], "1:1": [1080, 1080], "9:16": [720, 1280] };
    [canvas.width, canvas.height] = ratios[ratio];
    $("#resolution-badge").textContent = `${canvas.width} × ${canvas.height}`;
    $("#preview-size").textContent = ratio;
    buildRuler();
    updateTimeline();
    drawPreview();
    markUnsaved();
    showToast("Text video generated locally.");
  }

  function togglePlayback() {
    if (state.textVideo) {
    if (state.textVideoPlaying) {
      state.textVideoPlaying = false;
      $("#play-icon").textContent = "▶";
      $("#play-button").setAttribute("aria-label", "Play video");
      cancelAnimationFrame(state.renderFrame);
      drawPreview();
    } else {
      if (state.textVideo.currentTime >= state.trimEnd) state.textVideo.currentTime = state.trimStart;
      state.textVideo.lastFrameTime = performance.now();
      state.textVideoPlaying = true;
      $("#play-icon").textContent = "Ⅱ";
      $("#play-button").setAttribute("aria-label", "Pause video");
      state.renderFrame = requestAnimationFrame(drawPreview);
    }
    return;
    }
    if (!video.src) return;
    if (video.paused) {
      if (video.currentTime < state.trimStart || video.currentTime >= state.trimEnd) video.currentTime = state.trimStart;
      video.play().catch(() => showToast("Playback could not start. Try pressing play again.", true));
    } else {
      video.pause();
    }
  }

  function pointerToTime(event) {
    const bounds = $("#timeline-track").getBoundingClientRect();
    return Math.max(0, Math.min(state.duration, ((event.clientX - bounds.left) / bounds.width) * state.duration));
  }

  fileInput.addEventListener("change", (event) => {
    loadVideo(event.target.files[0]);
    event.target.value = "";
  });
  $("#open-text-video").addEventListener("click", openTextVideo);
  $("#close-text-video").addEventListener("click", closeTextVideo);
  $("#generate-text-video").addEventListener("click", generateTextVideo);

  document.addEventListener("dragover", (event) => event.preventDefault());
  document.addEventListener("drop", (event) => {
    event.preventDefault();
    const file = [...event.dataTransfer.files].find((item) => item.type.startsWith("video/"));
    if (file) loadVideo(file);
    else showToast("Drop a video file to get started.", true);
  });

  video.addEventListener("loadedmetadata", resizeCanvas);
  video.addEventListener("timeupdate", () => {
    if (video.currentTime >= state.trimEnd && !video.paused) {
      video.pause();
      video.currentTime = state.trimEnd;
    }
    updateTimeline();
  });
  video.addEventListener("play", () => {
    $("#play-icon").textContent = "Ⅱ";
    $("#play-button").setAttribute("aria-label", "Pause video");
  });
  video.addEventListener("pause", () => {
    $("#play-icon").textContent = "▶";
    $("#play-button").setAttribute("aria-label", "Play video");
    drawPreview();
  });
  video.addEventListener("ended", () => {
    video.currentTime = state.trimStart;
  });
  $("#play-button").addEventListener("click", togglePlayback);
  $("#rewind-button").addEventListener("click", () => {
    if (state.textVideo) state.textVideo.currentTime = Math.max(state.trimStart, state.textVideo.currentTime - 5);
    else if (video.src) video.currentTime = Math.max(state.trimStart, video.currentTime - 5);
    drawPreview();
  });
  $("#forward-button").addEventListener("click", () => {
    if (state.textVideo) state.textVideo.currentTime = Math.min(state.trimEnd, state.textVideo.currentTime + 5);
    else if (video.src) video.currentTime = Math.min(state.trimEnd, video.currentTime + 5);
    drawPreview();
  });
  $("#speed-select").addEventListener("change", (event) => {
    const playbackRate = Number(event.target.value);
    if (state.textVideo) state.textVideo.playbackRate = playbackRate;
    else video.playbackRate = playbackRate;
    markUnsaved();
  });
  $("#track-seek").addEventListener("click", (event) => {
    if (state.duration) {
      const time = pointerToTime(event);
      if (state.textVideo) {
        state.textVideo.currentTime = time;
        state.textVideo.lastFrameTime = performance.now();
        drawPreview();
      } else {
        video.currentTime = time;
      }
      if (!state.textVideo && (video.currentTime < state.trimStart || video.currentTime > state.trimEnd)) video.pause();
    }
  });

  function beginTrimDrag(event, handle) {
    if (!state.duration) return;
    event.preventDefault();
    state.draggingTrim = handle;
    document.addEventListener("pointermove", moveTrim);
    document.addEventListener("pointerup", endTrim);
  }
  function moveTrim(event) {
    if (!state.draggingTrim) return;
    const time = pointerToTime(event);
    const minimum = Math.min(.25, state.duration / 100);
    if (state.draggingTrim === "start") state.trimStart = Math.min(time, state.trimEnd - minimum);
    else state.trimEnd = Math.max(time, state.trimStart + minimum);
    if (state.textVideo) {
      if (state.textVideo.currentTime < state.trimStart || state.textVideo.currentTime > state.trimEnd) state.textVideo.currentTime = state.trimStart;
    } else if (video.currentTime < state.trimStart || video.currentTime > state.trimEnd) {
      video.currentTime = state.trimStart;
    }
    updateTimeline();
    markUnsaved();
  }
  function endTrim() {
    state.draggingTrim = null;
    document.removeEventListener("pointermove", moveTrim);
    document.removeEventListener("pointerup", endTrim);
  }
  $("#trim-start-handle").addEventListener("pointerdown", (event) => beginTrimDrag(event, "start"));
  $("#trim-end-handle").addEventListener("pointerdown", (event) => beginTrimDrag(event, "end"));

  document.querySelectorAll(".inspector-tab").forEach((tab) => tab.addEventListener("click", () => setPanel(tab.dataset.panel)));
  document.querySelectorAll(".filter-card").forEach((card) => card.addEventListener("click", () => setFilter(card.dataset.filter)));
  document.querySelectorAll(".suggestion").forEach((button) => button.addEventListener("click", () => applyPrompt(button.dataset.prompt)));
  $("#send-prompt").addEventListener("click", () => applyPrompt($("#prompt-input").value));
  $("#prompt-input").addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") applyPrompt($("#prompt-input").value);
  });
  $("#brightness-slider").addEventListener("input", (event) => { state.brightness = Number(event.target.value); updateAdjustmentLabels(); markUnsaved(); });
  $("#contrast-slider").addEventListener("input", (event) => { state.contrast = Number(event.target.value); updateAdjustmentLabels(); markUnsaved(); });
  $("#saturation-slider").addEventListener("input", (event) => { state.saturation = Number(event.target.value); updateAdjustmentLabels(); markUnsaved(); });
  $("#reset-adjustments").addEventListener("click", () => setFilter("none"));
  $("#title-input").addEventListener("input", (event) => {
    state.title = event.target.value;
    $("#sample-title").textContent = state.title || "Your title here";
    updateCaption();
    markUnsaved();
  });
  $("#title-style").addEventListener("change", (event) => { state.titleStyle = event.target.value; updateCaption(); markUnsaved(); });
  document.querySelectorAll(".placement-button").forEach((button) => button.addEventListener("click", () => {
    state.titlePosition = button.dataset.position;
    document.querySelectorAll(".placement-button").forEach((item) => item.classList.toggle("selected", item === button));
    updateCaption();
    markUnsaved();
  }));
  $("#clear-title").addEventListener("click", () => {
    state.title = "";
    $("#title-input").value = "";
    $("#sample-title").textContent = "Your title here";
    updateCaption();
    markUnsaved();
  });
  $("#fit-button").addEventListener("click", () => {
    stage.classList.toggle("fit-preview");
    showToast(stage.classList.contains("fit-preview") ? "Preview fitted to workspace." : "Preview restored.");
  });

  async function exportTextVideo() {
    if (!canvas.captureStream || !window.MediaRecorder) {
      showToast("Video export is not supported in this browser.", true);
      return;
    }
    const mimeType = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].find((type) => MediaRecorder.isTypeSupported(type));
    if (!mimeType) {
      showToast("WebM export is not supported in this browser.", true);
      return;
    }

    const button = $("#export-button");
    state.textVideoPlaying = false;
    cancelAnimationFrame(state.renderFrame);
    state.textVideo.currentTime = state.trimStart;
    state.textVideo.lastFrameTime = performance.now();
    drawPreview();

    button.disabled = true;
    button.textContent = "Exporting…";
    const stream = canvas.captureStream(30);
    const chunks = [];
    const recorder = new MediaRecorder(stream, { mimeType });
    const recorderDone = new Promise((resolve, reject) => {
      recorder.addEventListener("dataavailable", (event) => {
        if (event.data.size) chunks.push(event.data);
      });
      recorder.addEventListener("error", () => reject(new Error("The browser could not encode this video.")), { once: true });
      recorder.addEventListener("stop", resolve, { once: true });
    });

    recorder.start(250);
    state.textVideoPlaying = true;
    state.renderFrame = requestAnimationFrame(drawPreview);
    const stopTimer = window.setInterval(() => {
      if (state.textVideo.currentTime >= state.trimEnd && recorder.state === "recording") recorder.stop();
    }, 50);

    try {
      await recorderDone;
      const blob = new Blob(chunks, { type: mimeType });
      if (!blob.size) throw new Error("The browser created an empty video.");
      const downloadUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = "cutscene-text-video.webm";
      link.click();
      setTimeout(() => URL.revokeObjectURL(downloadUrl), 60_000);
      showToast("Text video exported and downloaded.");
    } catch (error) {
      if (recorder.state === "recording") recorder.stop();
      await recorderDone.catch(() => {});
      showToast(error.message || "Video export failed.", true);
    } finally {
      window.clearInterval(stopTimer);
      state.textVideoPlaying = false;
      cancelAnimationFrame(state.renderFrame);
      stream.getTracks().forEach((track) => track.stop());
      state.textVideo.currentTime = state.trimStart;
      button.disabled = false;
      button.innerHTML = '<span aria-hidden="true">↗</span> Export video';
      drawPreview();
    }
  }

  async function exportVideo() {
    if (state.textVideo) {
      await exportTextVideo();
      return;
    }
    if (!video.src || !canvas.captureStream || !window.MediaRecorder) {
      showToast("Video export is not supported in this browser.", true);
      return;
    }
    const button = $("#export-button");
    const wasPlaying = !video.paused;
    const originalTime = video.currentTime;
    const originalRate = video.playbackRate;
    const mimeType = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].find((type) => MediaRecorder.isTypeSupported(type));
    if (!mimeType) {
      showToast("WebM export is not supported in this browser.", true);
      return;
    }

    button.disabled = true;
    button.textContent = "Preparing…";
    video.pause();
    video.currentTime = state.trimStart;
    await new Promise((resolve) => {
      if (Math.abs(video.currentTime - state.trimStart) < .02) resolve();
      else video.addEventListener("seeked", resolve, { once: true });
    });
    drawPreview();

    const stream = canvas.captureStream(30);
    let audioStream = null;
    try {
      const captureAudio = video.captureStream || video.webkitCaptureStream;
      if (captureAudio) {
        audioStream = captureAudio.call(video);
        audioStream.getAudioTracks().forEach((track) => stream.addTrack(track));
      }
    } catch {
      showToast("Exporting video without audio; this browser could not capture the source audio.");
    }
    const chunks = [];
    const recorder = new MediaRecorder(stream, { mimeType });
    const recorderDone = new Promise((resolve, reject) => {
      recorder.addEventListener("dataavailable", (event) => {
        if (event.data.size) chunks.push(event.data);
      });
      recorder.addEventListener("error", () => reject(new Error("The browser could not encode this video.")), { once: true });
      recorder.addEventListener("stop", resolve, { once: true });
    });
    const stopAtTrim = () => {
      if (video.currentTime >= state.trimEnd && recorder.state === "recording") recorder.stop();
    };
    video.addEventListener("timeupdate", stopAtTrim);
    recorder.start(250);
    try {
      await video.play();
      button.textContent = "Exporting…";
      await recorderDone;
      const blob = new Blob(chunks, { type: mimeType });
      if (!blob.size) throw new Error("The browser created an empty video.");
      const downloadUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = `${state.fileName || "cutscene"}-edited.webm`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(downloadUrl), 60_000);
      showToast("Export complete. Your edited video has been downloaded.");
    } catch (error) {
      if (recorder.state === "recording") recorder.stop();
      await recorderDone.catch(() => {});
      showToast(error.message || "Video export failed.", true);
    } finally {
      video.removeEventListener("timeupdate", stopAtTrim);
      stream.getTracks().forEach((track) => track.stop());
      if (audioStream) audioStream.getTracks().forEach((track) => track.stop());
      video.pause();
      video.playbackRate = originalRate;
      video.currentTime = wasPlaying ? state.trimStart : Math.min(originalTime, state.trimEnd);
      button.disabled = false;
      button.innerHTML = '<span aria-hidden="true">↗</span> Export video';
      drawPreview();
    }
  }
  $("#export-button").addEventListener("click", exportVideo);

  window.addEventListener("beforeunload", () => {
    if (state.url) URL.revokeObjectURL(state.url);
  });
})();
