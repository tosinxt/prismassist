const express = require('express');
const path = require('path');
const cors = require('cors');
const apiRoutes = require('./routes/api.routes');
const { errorHandler, notFound } = require('./middleware/errorHandler');

const app = express();

// ---------------------------------------------------------------------------
// Core middleware
// ---------------------------------------------------------------------------

app.use(cors());                  // Allow requests from separate frontends
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ---------------------------------------------------------------------------
// Static frontend (served from /public)
// ---------------------------------------------------------------------------

app.use(express.static(path.join(__dirname, '..', 'public')));

// ---------------------------------------------------------------------------
// API routes
// ---------------------------------------------------------------------------

app.use('/api', apiRoutes);

// Serve the SPA index for any non-API, non-asset request
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

// ---------------------------------------------------------------------------
// Error handling (must be last)
// ---------------------------------------------------------------------------

app.use(notFound);
app.use(errorHandler);

module.exports = app;
