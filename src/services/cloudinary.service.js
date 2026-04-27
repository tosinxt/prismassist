const { cloudinary, cloudinaryEnabled } = require('../config/cloudinary');

// ---------------------------------------------------------------------------
// Upload a single frame image to Cloudinary
// ---------------------------------------------------------------------------

async function uploadFrame(localPath, videoId, frameIndex) {
  if (!cloudinaryEnabled) return null;

  try {
    const result = await cloudinary.uploader.upload(localPath, {
      folder: `video-scripts/${videoId}/frames`,
      public_id: `frame_${String(frameIndex).padStart(3, '0')}`,
      resource_type: 'image',
    });
    return result.secure_url;
  } catch (err) {
    console.warn(`Frame ${frameIndex} upload failed:`, err.message);
    return null;
  }
}

// ---------------------------------------------------------------------------
// Generate a cleaned avatar reference image from a raw frame
// ---------------------------------------------------------------------------

async function generateAvatarImage(referenceFramePath, videoId) {
  const fs = require('fs');

  if (!referenceFramePath || !fs.existsSync(referenceFramePath)) return null;
  if (!cloudinaryEnabled) {
    console.warn('Cloudinary not configured — cannot process avatar frame');
    return null;
  }

  try {
    console.log('Uploading reference frame and removing watermarks...');

    const uploaded = await cloudinary.uploader.upload(referenceFramePath, {
      folder: `video-scripts/${videoId}`,
      public_id: 'avatar_raw',
      resource_type: 'image',
    });

    const removalTransformation = [
      { effect: 'gen_remove', prompt: 'watermark, text overlay, logo, caption, subtitle' },
    ];

    const cleanedUrl = cloudinary.url(uploaded.public_id, {
      transformation: [
        ...removalTransformation,
        { quality: 'auto:best' },
        { fetch_format: 'auto' },
      ],
      secure: true,
    });

    const downloadUrl = cloudinary.url(uploaded.public_id, {
      transformation: [...removalTransformation, { flags: 'attachment' }],
      secure: true,
    });

    return {
      cloudinaryUrl: cleanedUrl,
      downloadUrl,
      rawUrl: uploaded.secure_url,
    };
  } catch (err) {
    console.warn('Avatar frame processing failed:', err.message);
    return null;
  }
}

// ---------------------------------------------------------------------------
// Upload a batch of frame objects and attach Cloudinary URLs
// ---------------------------------------------------------------------------

async function uploadFramesBatch(frames, videoId) {
  return Promise.all(
    frames.map(async (frame) => {
      const cloudinaryUrl = await uploadFrame(frame.path, videoId, frame.index);
      return {
        index: frame.index,
        timestamp: frame.timestamp,
        cloudinaryUrl,
        downloadUrl: cloudinaryUrl
          ? cloudinaryUrl.replace('/upload/', '/upload/fl_attachment/')
          : null,
      };
    })
  );
}

module.exports = { uploadFrame, generateAvatarImage, uploadFramesBatch };
