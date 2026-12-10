// ===== IMPORT REQUIRED PACKAGES =====
// dotenv: Loads the settings from the .env file into process.env
require('dotenv').config();
// Express: Web framework for creating HTTP server and serving static files
const express = require('express');
// CosmosClient: Official Azure SDK to read data from Cosmos DB
const { CosmosClient } = require('@azure/cosmos');

// ===== INITIALIZE EXPRESS APPLICATION =====
const app = express();
// Use environment variable PORT if available (required for Azure), otherwise use 3000
const PORT = process.env.PORT || 3000;

// ===== COSMOS DB SETTINGS =====
// These come from the .env file locally, or from the App Settings on Azure
const COSMOS_ENDPOINT = process.env.COSMOS_ENDPOINT;
const COSMOS_KEY = process.env.COSMOS_KEY;
const DATABASE_NAME = process.env.COSMOS_DATABASE || 'RideauCanalDB';
const CONTAINER_NAME = process.env.COSMOS_CONTAINER || 'SensorAggregations';

// Stop the app with a clear message if the settings are missing
if (!COSMOS_ENDPOINT || !COSMOS_KEY) {
    console.error('Missing COSMOS_ENDPOINT or COSMOS_KEY. Copy .env.example to .env and fill it in.');
    process.exit(1);
}

// ===== CONNECT TO COSMOS DB =====
// We create the client only once and reuse it for every request
const cosmosClient = new CosmosClient({ endpoint: COSMOS_ENDPOINT, key: COSMOS_KEY });
const container = cosmosClient.database(DATABASE_NAME).container(CONTAINER_NAME);

// ===== THE THREE SKATEWAY LOCATIONS =====
// "id" is the value of the "location" field in Cosmos DB (also the partition key)
// "name" is the text we show on the dashboard
const LOCATIONS = [
    { id: 'dows-lake', name: "Dow's Lake" },
    { id: 'fifth-avenue', name: 'Fifth Avenue' },
    { id: 'nac', name: 'NAC' }
];

// ===== FIELDS TO READ =====
// We only select the fields the dashboard needs
// (Cosmos DB system fields like _rid and _etag are not sent to the browser)
const FIELDS = 'c.id, c.location, c.windowEnd, c.avgIceThickness, c.minIceThickness, c.maxIceThickness, '
    + 'c.avgSurfaceTemperature, c.minSurfaceTemperature, c.maxSurfaceTemperature, '
    + 'c.maxSnowAccumulation, c.avgExternalTemperature, c.readingCount, c.safetyStatus';

// ===== CONFIGURE EXPRESS MIDDLEWARE =====
// Serve static files (HTML, CSS, JS) from the 'public' directory
app.use(express.static('public'));

// ===== HELPER: GET THE LATEST DOCUMENT FOR ONE LOCATION =====
// Stream Analytics writes one document per location every 5 minutes
// We sort by windowEnd and keep only the newest one (TOP 1)
async function getLatest(locationId) {
    const querySpec = {
        query: `SELECT TOP 1 ${FIELDS} FROM c WHERE c.location = @location ORDER BY c.windowEnd DESC`,
        parameters: [{ name: '@location', value: locationId }]
    };
    // Giving the partition key makes the query cheaper (it reads only one partition)
    const { resources } = await container.items.query(querySpec, { partitionKey: locationId }).fetchAll();
    // If there is no data yet for this location, return null
    return resources[0] || null;
}

// ===== HELPER: OVERALL SYSTEM STATUS =====
// The overall status is the worst status of the three locations
// Unsafe is worse than Caution, and Caution is worse than Safe
function getOverallStatus(documents) {
    const statuses = documents.filter(doc => doc !== null).map(doc => doc.safetyStatus);
    if (statuses.length === 0) return 'No data';
    if (statuses.includes('Unsafe')) return 'Unsafe';
    if (statuses.includes('Caution')) return 'Caution';
    return 'Safe';
}

// ===== API: LATEST DATA FOR EACH LOCATION =====
// Used by the 3 location cards and the overall status
app.get('/api/latest', async (req, res) => {
    try {
        // Run the 3 queries at the same time
        const documents = await Promise.all(LOCATIONS.map(location => getLatest(location.id)));
        // Put the location name next to its data
        const locations = LOCATIONS.map((location, index) => ({
            id: location.id,
            name: location.name,
            data: documents[index]
        }));
        res.json({ locations: locations, overallStatus: getOverallStatus(documents) });
    } catch (error) {
        // Don't crash the server if Cosmos DB can't be reached
        console.error('Error reading latest data:', error.message);
        res.status(500).json({ error: 'Could not read the latest data from Cosmos DB.' });
    }
});

// ===== API: HISTORY FOR THE CHARTS =====
// Example: /api/history?minutes=60 returns the last hour (default 60, min 5, max 1440)
app.get('/api/history', async (req, res) => {
    // Read the number of minutes from the URL and keep it in a safe range
    let minutes = parseInt(req.query.minutes, 10) || 60;
    minutes = Math.min(Math.max(minutes, 5), 1440);

    // The oldest time we want, in the same ISO format as windowEnd
    const since = new Date(Date.now() - minutes * 60 * 1000).toISOString();

    try {
        const querySpec = {
            query: `SELECT ${FIELDS} FROM c WHERE c.windowEnd >= @since ORDER BY c.windowEnd ASC`,
            parameters: [{ name: '@since', value: since }]
        };
        const { resources } = await container.items.query(querySpec).fetchAll();
        res.json({ minutes: minutes, since: since, count: resources.length, items: resources });
    } catch (error) {
        console.error('Error reading history:', error.message);
        res.status(500).json({ error: 'Could not read the history from Cosmos DB.' });
    }
});

// ===== API: SHORT SYSTEM SUMMARY =====
// Overall status, time of the newest data, and the status of each location
app.get('/api/status', async (req, res) => {
    try {
        const documents = await Promise.all(LOCATIONS.map(location => getLatest(location.id)));
        // Find the newest windowEnd of the three locations
        const times = documents.filter(doc => doc !== null).map(doc => doc.windowEnd).sort();
        res.json({
            overallStatus: getOverallStatus(documents),
            lastUpdate: times.length > 0 ? times[times.length - 1] : null,
            locations: LOCATIONS.map((location, index) => ({
                id: location.id,
                name: location.name,
                safetyStatus: documents[index] ? documents[index].safetyStatus : 'No data'
            }))
        });
    } catch (error) {
        console.error('Error reading status:', error.message);
        res.status(500).json({ error: 'Could not read the status from Cosmos DB.' });
    }
});

// ===== CREATE HEALTH CHECK ENDPOINT =====
// Azure App Service uses this to check if your app is running
app.get('/health', (req, res) => {
    res.status(200).send('OK');
});

// ===== START HTTP SERVER =====
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    console.log(`Open http://localhost:${PORT} in your browser`);
});
