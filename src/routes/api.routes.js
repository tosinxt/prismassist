const express = require('express');
const multer = require('multer');
const uploadController = require('../controllers/upload.controller');
const regenerateController = require('../controllers/regenerate.controller');

const router = express.Router();
const upload = multer({ dest: 'uploads/' });

router.post('/upload', upload.single('video'), uploadController.upload);
router.post('/regenerate', regenerateController.regenerate);

module.exports = router;
