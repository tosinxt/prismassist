const { genAI, fileManager } = require('../config/gemini');
const { FileState } = require('@google/generative-ai/server');

// ---------------------------------------------------------------------------
// Model selection with quota fallback
// ---------------------------------------------------------------------------

const MODELS = ['gemini-2.5-pro', 'gemini-2.5-flash'];

async function getModel() {
  for (const name of MODELS) {
    try {
      const m = genAI.getGenerativeModel({ model: name });
      await m.generateContent('ping');
      console.log(`Using model: ${name}`);
      return m;
    } catch (err) {
      const isQuota = err.status === 429 || /quota|rate.limit/i.test(err.message);
      if (isQuota) {
        console.warn(`${name} quota exceeded — trying fallback`);
        continue;
      }
      throw err;
    }
  }
  throw new Error('All Gemini models are over quota. Try again later.');
}

// ---------------------------------------------------------------------------
// Upload a local file to the Gemini Files API and wait until it is ACTIVE
// ---------------------------------------------------------------------------

async function uploadAndWaitForFile(localPath, mimeType, displayName) {
  const uploadResponse = await fileManager.uploadFile(localPath, { mimeType, displayName });

  let file = uploadResponse.file;
  console.log(`Processing file: ${file.name} — state: ${file.state}`);

  while (file.state === FileState.PROCESSING) {
    await new Promise((r) => setTimeout(r, 3000));
    file = await fileManager.getFile(file.name);
    console.log(`File state: ${file.state}`);
  }

  if (file.state === FileState.FAILED) {
    throw new Error('Gemini failed to process the video file');
  }

  return file;
}

async function deleteFile(fileName) {
  await fileManager.deleteFile(fileName).catch(() => {});
}

// ---------------------------------------------------------------------------
// Video analysis — returns structured scene data
// ---------------------------------------------------------------------------

const ANALYSIS_PROMPT = `You are a professional video scriptwriter and director. Watch this entire video carefully from start to finish.

Your task is to produce a detailed production script that will be used to recreate this video with an AI avatar system.

For each scene, you must capture:
- **script**: The EXACT verbatim words spoken by the person — word for word, exactly as said, including any imperfect grammar or natural speech. Do not correct or polish the language. If they pause mid-sentence, include it. If they repeat a word, include it.
- **meta**: A detailed director's description of what is physically happening — what the person is doing with their hands, body, eyes, what objects are in frame, how they are moving, the background, lighting, framing. Be specific enough that a video director could recreate the exact shot.

Return a JSON object in this exact format:
{
  "avatarDescription": "A detailed physical description of the person in the video — their gender, skin tone, hair (colour, length, style), face shape, eye colour, any distinguishing features, what they are wearing (colours, style, fit), their overall aesthetic and vibe. Be specific enough that an image generation model could recreate this exact person as a still portrait.",
  "scenes": [
    {
      "sceneId": "scene_1",
      "startTime": 0,
      "endTime": 5,
      "title": "Short descriptive title",
      "script": "exact verbatim words spoken",
      "meta": "detailed physical description of what is happening visually"
    }
  ]
}

Rules:
- Split scenes at every natural topic change, cut, or visual shift
- script must be verbatim — do NOT paraphrase or clean up speech
- meta must be detailed enough for a director to recreate the exact shot
- If there is no speech in a scene, set script to ""
- Cover every moment of the video from start to finish, nothing skipped`;

async function analyseVideo(file) {
  const model = await getModel();

  const result = await model.generateContent([
    { fileData: { mimeType: file.mimeType, fileUri: file.uri } },
    { text: ANALYSIS_PROMPT },
  ]);

  return parseGeminiJSON(result.response.text());
}

// ---------------------------------------------------------------------------
// Script rewrite with a different tone
// ---------------------------------------------------------------------------

async function rewriteScript(fileName, scenes, tone = 'cinematic') {
  const model = await getModel();

  const sceneList = scenes
    .map((s) => `Scene ${s.sceneId}:\nscript: "${s.script}"\nmeta: ${s.meta}`)
    .join('\n\n');

  const result = await model.generateContent(
    `Rewrite this video script for "${fileName}" in a "${tone}" tone.\n` +
    `Keep the same scene structure but update script and meta to match the new tone.\n\n` +
    `${sceneList}\n\n` +
    `Return same JSON: { "scenes": [...with sceneId, startTime, endTime, title, script, meta] }`
  );

  return parseGeminiJSON(result.response.text());
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function parseGeminiJSON(text) {
  const stripped = text.replace(/```(?:json)?\s*/gi, '').replace(/```/g, '');
  const match = stripped.match(/\{[\s\S]*\}/);
  if (!match) {
    console.error('Raw Gemini response:', text);
    throw new Error('Failed to parse response from AI');
  }
  return JSON.parse(match[0]);
}

module.exports = {
  uploadAndWaitForFile,
  deleteFile,
  analyseVideo,
  rewriteScript,
};
