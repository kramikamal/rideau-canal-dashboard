# API Documentation

The dashboard backend (`server.js`) gives the web page a small JSON API. All the data comes from the Cosmos DB container `SensorAggregations`, where Stream Analytics writes one document per location every 5 minutes.

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/api/latest` | The newest 5-minute aggregation for each location, plus the overall status |
| GET | `/api/history?minutes=60` | All aggregations from the last N minutes (default 60, min 5, max 1440) |
| GET | `/api/status` | A short summary: overall status, last update time, and the status of each location |
| GET | `/health` | Checks that the server is running (does not call Cosmos DB) |

The overall status is the worst status of the three locations: Unsafe, then Caution, then Safe.

## GET /api/latest

**Request**
```
GET /api/latest
```

**Response (200)**
```json
{
  "locations": [
    {
      "id": "nac",
      "name": "NAC",
      "data": {
        "id": "nac-2026-12-10T16:35:00.0000000Z",
        "location": "nac",
        "windowEnd": "2026-12-10T16:35:00.0000000Z",
        "avgIceThickness": 23.84,
        "minIceThickness": 23.3,
        "maxIceThickness": 24.4,
        "avgSurfaceTemperature": 1.14,
        "minSurfaceTemperature": 0.7,
        "maxSurfaceTemperature": 1.7,
        "maxSnowAccumulation": 7.5,
        "avgExternalTemperature": -0.85,
        "readingCount": 12,
        "safetyStatus": "Unsafe"
      }
    }
  ],
  "overallStatus": "Unsafe"
}
```
The real response has 3 items in `locations` (Dow's Lake, Fifth Avenue, NAC). If a location has no data yet, its `data` is `null`.

## GET /api/history

**Request**
```
GET /api/history?minutes=60
```

**Response (200)**
```json
{
  "minutes": 60,
  "since": "2026-12-10T15:50:00.000Z",
  "count": 36,
  "items": [
    { "location": "dows-lake", "windowEnd": "2026-12-10T16:35:00.0000000Z", "avgIceThickness": 33.05, "safetyStatus": "Safe" }
  ]
}
```
Each item has the same fields as `data` in `/api/latest`. The items are sorted from the oldest to the newest.

## GET /api/status

**Response (200)**
```json
{
  "overallStatus": "Unsafe",
  "lastUpdate": "2026-12-10T16:40:00.0000000Z",
  "locations": [
    { "id": "dows-lake", "name": "Dow's Lake", "safetyStatus": "Safe" },
    { "id": "fifth-avenue", "name": "Fifth Avenue", "safetyStatus": "Caution" },
    { "id": "nac", "name": "NAC", "safetyStatus": "Unsafe" }
  ]
}
```

## GET /health

**Response (200)**
```
OK
```

## Errors

If Cosmos DB can't be reached, the `/api/...` endpoints return **500** with a message:
```json
{ "error": "Could not read the latest data from Cosmos DB." }
```
