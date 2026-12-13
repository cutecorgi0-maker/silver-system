# Cutscene

Cutscene is a static, browser-based video editor designed to deploy directly to GitHub Pages. It has a live canvas preview, trim handles, playback speed, color adjustments, text overlays, and a prompt-driven editing assistant.

It also includes an on-device Text to Video creator for turning a written prompt into an animated, editable canvas clip with selectable style, aspect ratio, and duration.

## Run locally

Open `index.html` in a modern browser, or serve this folder with any static file server. No build step, backend, account, or API key is required.

## Deploy to GitHub Pages

1. Push these files to a GitHub repository.
2. In the repository, open **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, select the branch and `/ (root)`, then save.

The app is static and uses relative asset paths, so it works from a project-site subpath as well as a custom domain.

## Notes

- Videos are loaded as local object URLs and are processed on-device; they are not uploaded.
- The editing assistant applies local rules for supported requests. It does not call a hosted AI model.
- Export records the edited canvas to WebM using browser `MediaRecorder`. Browser codec and audio-capture support vary; playback speed, color adjustments, and titles are included in the export.
