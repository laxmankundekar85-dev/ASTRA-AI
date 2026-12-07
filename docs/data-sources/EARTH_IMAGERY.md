# ASTRA AI — Satellite Imagery & 3D Earth Providers

## Globe Engine
- **CesiumJS** (`cesium`) integrated directly with React 19 and Vite 6 (`vite-plugin-static-copy` serving `/cesium/` assets locally).
- Progressive Level-of-Detail (LOD) tile streaming with built-in tile caching (`tileCacheSize: 250`), loading progress indicator, and error fallback.

## Configured Imagery Layers

| Layer ID | Provider | Max Zoom LOD | Date Timeline | Notes |
| --- | --- | --- | --- | --- |
| `satellite` | Esri World Imagery (`server.arcgisonline.com`) | Level 17 | No | High-resolution global-to-regional satellite photography |
| `true_color` | NASA GIBS `MODIS_Terra_CorrectedReflectance_TrueColor` | Level 9 | Yes | ~250m global daily satellite mosaic |
| `clouds` | NASA GIBS `MODIS_Aqua_CorrectedReflectance_TrueColor` | Level 9 | Yes | Afternoon cloud & storm pass |
| `air_quality` | NASA GIBS `MODIS_Terra_Aerosol` | Level 6 | Yes | Aerosol Optical Depth (AOD) overlay |
| `fire` | NASA GIBS `MODIS_Combined_Thermal_Anomalies_All` | Level 6 | Yes | Active thermal anomaly detections |
| `vegetation` | NASA GIBS `MODIS_Terra_NDVI_8Day` | Level 6 | Yes | 8-day canopy NDVI |
| `land_surface` | NASA GIBS `MODIS_Terra_Land_Surface_Temp_Day` | Level 6 | Yes | Daytime thermal surface radiance |
| `night_lights` | NASA GIBS `VIIRS_Black_Marble` | Level 8 | No | Nocturnal Earth lights |
| `natural_earth` | OpenStreetMap Standard Tiles | Level 18 | No | Geographic boundaries, cities, and terrain labels |

## Today-First NASA GIBS & MapLibre Overlays
- **Today-First Date Handling (`dateHelpers.js`)**: All satellite date pickers default to the user's local date (`getTodayLocalISO()`). When today's date is selected, NASA GIBS WMTS tile URLs automatically use the `default` time segment so the latest completed satellite pass renders without blank tiles.
- **2D MapLibre GL Modules**: Domain maps (Atmosphere, Disaster, Agriculture, Ocean, Solar & Energy, and Space Debris Ground Tracks) layer NASA GIBS WMTS overlays and SGP4 orbital ground tracks over **Esri World Imagery** (`server.arcgisonline.com`).

## Limitations
- NASA GIBS MODIS layers are capped at LOD 6–9 (~250m–1km) by the upstream WMTS service; zooming closer switches to or retains Esri World Imagery (up to LOD 17) for regional detail.
- Sentinel-2 / Copernicus and ISRO Bhuvan authenticated layers remain configurable via backend `.env` when credentials are provisioned.
