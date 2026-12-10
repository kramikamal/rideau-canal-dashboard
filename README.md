# Rideau Canal Dashboard

This repo is part of my CST8916 final project: [Rideau Canal Skateway Monitoring System](https://github.com/kramikamal/rideau-canal-monitoring).

## Overview

### Dashboard Features

- Overall status of the skateway (the worst status of the 3 locations)
- One panel for each location (Dow's Lake, Fifth Avenue, NAC) with its safety badge and values
- Two charts for the last hour: ice thickness and surface temperature
- A table with the recent 5-minute windows
- Auto-refresh every 30 seconds

I based the design on the ShopStream dashboard from the Week 10 lab and changed it for this project.

### Technologies Used

- Node.js and Express
- `@azure/cosmos` to read Cosmos DB
- HTML, CSS, JavaScript, and Chart.js
- Azure App Service

## Prerequisites

- Node.js 22 or newer
- A Cosmos DB account with the database `RideauCanalDB` and the container `SensorAggregations`

## Installation

```bash
git clone https://github.com/kramikamal/rideau-canal-dashboard.git
cd rideau-canal-dashboard
npm install
```

## Configuration

Copy `.env.example` to `.env` and add your values:

```
COSMOS_ENDPOINT=https://<account>.documents.azure.com:443/
COSMOS_KEY=<primary-key>
COSMOS_DATABASE=RideauCanalDB
COSMOS_CONTAINER=SensorAggregations
PORT=3000
```

The endpoint and the key are in the Azure portal: Cosmos DB account → Settings → Keys (URI and Primary key).

Then run the app and open http://localhost:3000:

```bash
npm start
```

## API Endpoints

| Endpoint | Description |
| --- | --- |
| `GET /api/latest` | latest 5-minute result for each location + overall status |
| `GET /api/history?minutes=60` | all results from the last 60 minutes |
| `GET /api/status` | overall status and the status of each location |
| `GET /health` | returns `OK` if the server is running |

Example request:

```
GET /api/status
```

Example response:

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

More examples are in [docs/api-documentation.md](docs/api-documentation.md).

## Deployment to Azure App Service

### Step-by-step Deployment Guide

1. In the Azure portal, create a **Web App**: resource group `rideau-canal-rg`, runtime **Node 24 LTS**, **Linux**, region **Sweden Central**, and a new **Free F1** plan.
2. Go to **Settings → Environment variables** and add the app settings: `COSMOS_ENDPOINT`, `COSMOS_KEY`, `COSMOS_DATABASE`, `COSMOS_CONTAINER`, and `SCM_DO_BUILD_DURING_DEPLOYMENT` = `true`. Click **Apply**.
3. Go to **Settings → Configuration** and turn on **SCM Basic Auth Publishing Credentials**.
4. Go to **Deployment Center**, choose **GitHub**, and select my repo `rideau-canal-dashboard` and the branch `main`. Click **Save**. This adds a GitHub Actions workflow to the repo.
5. Wait for the green check in the **Actions** tab on GitHub. After this, every push to `main` deploys the app.
6. Open the **Default domain** from the Overview page to see the dashboard.

### Configuration Settings

- Linux, Node 24 LTS, Free F1 plan
- Start command: `npm start` (from `package.json`)
- App settings: `COSMOS_ENDPOINT`, `COSMOS_KEY`, `COSMOS_DATABASE`, `COSMOS_CONTAINER`, `SCM_DO_BUILD_DURING_DEPLOYMENT`

## Dashboard Features

### Real-time Updates

The page gets new data from the API every 30 seconds. The time of the last update is shown at the top right. If the API does not answer, a message tells the user that the data may be old.

### Charts and Visualizations

The two charts (Chart.js) show the last hour, with one line per location: the average ice thickness and the average surface temperature.

### Safety Status Indicators

- **Safe** (green): ice ≥ 30 cm and surface ≤ -2 °C
- **Caution** (gold): ice ≥ 25 cm and surface ≤ 0 °C
- **Unsafe** (red): all other conditions

The status comes from the Stream Analytics query. The dashboard only shows it.

## Troubleshooting

- **"Missing COSMOS_ENDPOINT or COSMOS_KEY":** create the `.env` file. On Azure, check the app settings.
- **"Waiting for the first 5-minute window":** there is no data yet. Start the simulator and the Stream Analytics job, then wait 5 minutes.
- **The charts are empty:** they only show the last hour, so run the simulator again.
- **The Azure site is slow at first:** the Free tier sleeps when nobody uses it, so the first load takes about 30 seconds.
