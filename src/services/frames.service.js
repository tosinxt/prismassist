const fs = require('fs');
const path = require('path');
const { execSync, exec } = require('child_process');

const UPLOADS_DIR = path.join(process.cwd(), 'uploads');

// ---------------------------------------------------------------------------
// Get video duration in seconds via ffprobe
// ---------------------------------------------------------------------------

function getVideoDuration(videoPath) {
  try {
    const out = execSync(
      `ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${videoPath}"`,
      { encoding: 'utf8' }
    );
    return Math.round(parseFloat(out.trim()));
  } catch {
    return 60;
  }
}

// ---------------------------------------------------------------------------
// Extract scene-transition frames from a video (with time-based fallback)
// Returns { frames: [{ path, timestamp, index }], referenceFramePath }
// ---------------------------------------------------------------------------

function extractFramesLocal(videoPath, videoId, duration) {
  return new Promise((resolve) => {
    const framesDir = path.join(UPLOADS_DIR, `frames_${videoId}`);
    fs.mkdirSync(framesDir, { recursive: true });

    const outputPattern = path.join(framesDir, 'frame_%05d.jpg');
    const detectCmd =
      `ffmpeg -i "${videoPath}" ` +
      `-vf "select='eq(n\\,0)+gt(scene\\,0.35)',scale=960:-1,showinfo" ` +
      `-vsync vfr -q:v 2 "${outputPattern}" -y 2>&1`;

    exec(detectCmd, async (err, stdout, stderr) => {
      const combined = (stdout || '') + (stderr || '');
      const timeMatches = [...combined.matchAll(/pts_time:([\d.]+)/g)].map((m) =>
        parseFloat(m[1])
      );

      let files = fs
        .readdirSync(framesDir)
        .filter((f) => f.endsWith('.jpg'))
        .sort();

      if (files.length === 0) {
        // Fallback: time-based extraction
        const interval = Math.max(1, Math.floor(duration / 10));
        exec(
          `ffmpeg -i "${videoPath}" -vf "fps=1/${interval},scale=960:-1" -q:v 2 "${outputPattern}" -y`,
          () => {
            files = fs
              .readdirSync(framesDir)
              .filter((f) => f.endsWith('.jpg'))
              .sort()
              .slice(0, 10);

            const frames = files.map((f, i) => ({
              path: path.join(framesDir, f),
              timestamp: i * interval,
              index: i + 1,
            }));

            const referenceFramePath = frames[0]?.path || null;
            resolve({ frames, referenceFramePath });
          }
        );
        return;
      }

      const frames = files.slice(0, 20).map((f, i) => ({
        path: path.join(framesDir, f),
        timestamp:
          timeMatches[i] !== undefined
            ? Math.round(timeMatches[i])
            : Math.round((i / files.length) * duration),
        index: i + 1,
      }));

      // Copy first frame as reference before uploads might move/delete it
      const referenceFramePath = path.join(UPLOADS_DIR, `ref_${videoId}.jpg`);
      try {
        fs.copyFileSync(frames[0].path, referenceFramePath);
      } catch (_) {}

      console.log(`Scene detection found ${frames.length} transition frames`);
      resolve({ frames, referenceFramePath });
    });
  });
}

// ---------------------------------------------------------------------------
// Cleanup helpers
// ---------------------------------------------------------------------------

function cleanupFiles(...filePaths) {
  for (const p of filePaths) {
    if (p) {
      try {
        fs.unlinkSync(p);
      } catch (_) {}
    }
  }
}

function cleanupFrames(frames, referenceFramePath) {
  frames.forEach((f) => cleanupFiles(f.path));
  cleanupFiles(referenceFramePath);
}

module.exports = {
  getVideoDuration,
  extractFramesLocal,
  cleanupFrames,
  cleanupFiles,
};
