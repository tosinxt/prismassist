const fs = require('fs');
const geminiService = require('../services/gemini.service');
const framesService = require('../services/frames.service');
const cloudinaryService = require('../services/cloudinary.service');

/**
 * POST /api/upload
 * Accepts a multipart video upload, analyses it with Gemini,
 * extracts scene frames, and returns the full production script.
 */
async function upload(req, res, next) {
  const videoPath = req.file?.path;

  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No video file provided' });
    }

    const { originalname: fileName, mimetype } = req.file;
    const mimeType = mimetype || 'video/mp4';
    const videoId = `vid_${Date.now()}`;

    console.log(`Uploading to Gemini Files API: ${fileName}`);

    // 1. Upload to Gemini and wait for processing
    const geminiFile = await geminiService.uploadAndWaitForFile(videoPath, mimeType, fileName);

    console.log('File ready — running analysis...');

    // 2. Extract local frames (needed before parallel ops)
    const duration = framesService.getVideoDuration(videoPath);
    const { frames, referenceFramePath } = await framesService.extractFramesLocal(
      videoPath,
      videoId,
      duration
    );

    // 3. Run Gemini analysis + avatar generation + frame uploads in parallel
    const [script, avatarImage, uploadedFrames] = await Promise.all([
      geminiService.analyseVideo(geminiFile),
      cloudinaryService.generateAvatarImage(referenceFramePath, videoId),
      cloudinaryService.uploadFramesBatch(frames, videoId),
    ]);

    // 4. Cleanup
    framesService.cleanupFrames(frames, referenceFramePath);
    framesService.cleanupFiles(videoPath);
    await geminiService.deleteFile(geminiFile.name);

    return res.json({
      videoId,
      fileName,
      frames: uploadedFrames,
      script,
      avatarImage,
      processedAt: new Date().toISOString(),
    });
  } catch (err) {
    framesService.cleanupFiles(videoPath);
    next(err);
  }
}

module.exports = { upload };
