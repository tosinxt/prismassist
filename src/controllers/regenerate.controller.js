const geminiService = require('../services/gemini.service');

/**
 * POST /api/regenerate
 * Rewrites an existing script with a new tone.
 */
async function regenerate(req, res, next) {
  try {
    const { fileName, scenes, tone } = req.body;

    if (!fileName || !scenes) {
      return res.status(400).json({ error: 'Missing required parameters: fileName and scenes' });
    }

    const script = await geminiService.rewriteScript(fileName, scenes, tone);

    return res.json({
      script,
      regeneratedAt: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { regenerate };
