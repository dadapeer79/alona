const serverless = require('serverless-http');

// Import the Express app from the backend folder
// We export a single serverless handler that forwards all requests under /api/*
const backend = require('../../backend/server');

// backend may export { app, startServer } or just app
const app = backend.app || backend;

// Ensure MongoDB connection is established for serverless invocations.
// If backend exposes `connectMongo`, call it once and cache via module scope.
if (backend.connectMongo && !global.__ALONA_DB_CONNECTED) {
	global.__ALONA_DB_CONNECTED = true;
	// start the connection in background (don't await here to avoid cold-start delay too long)
	backend.connectMongo().catch(err => console.error('DB connect (serverless) error:', err.message));
}

module.exports = serverless(app);
