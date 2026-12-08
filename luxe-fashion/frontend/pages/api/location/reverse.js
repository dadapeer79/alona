// ============================================
// REVERSE GEOCODING API — /api/location/reverse
// Converts browser latitude/longitude into verified street/area/city/state/pincode/country
// using OpenStreetMap Nominatim server-side (custom User-Agent required by OSM policy).
// ============================================

function pickFirst(...values) {
  for (const val of values) {
    if (typeof val === 'string' && val.trim()) {
      return val.trim();
    }
  }
  return '';
}

function normalizePincode(rawPostcode) {
  if (typeof rawPostcode !== 'string') return '';
  const trimmed = rawPostcode.trim();
  // Prefer clean 6-digit Indian PIN if present, otherwise return trimmed postcode verbatim
  const sixDigit = trimmed.replace(/\s+/g, '');
  return sixDigit;
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const rawLat = req.query.lat;
  const rawLon = req.query.lon ?? req.query.lng;

  const lat = Number(rawLat);
  const lon = Number(rawLon);

  if (
    rawLat === undefined ||
    rawLon === undefined ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < -90 ||
    lat > 90 ||
    lon < -180 ||
    lon > 180
  ) {
    return res.status(400).json({
      error: 'Valid latitude (-90 to 90) and longitude (-180 to 180) are required.',
      code: 'INVALID_COORDINATES',
    });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    const url = new URL('https://nominatim.openstreetmap.org/reverse');
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('lat', lat.toFixed(6));
    url.searchParams.set('lon', lon.toFixed(6));
    url.searchParams.set('addressdetails', '1');
    url.searchParams.set('zoom', '18');

    const response = await fetch(url.toString(), {
      method: 'GET',
      headers: {
        'User-Agent': 'ALONA-LABEL-Marketplace/1.0 (+https://alonalabel.com)',
        'Accept-Language': 'en',
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    clearTimeout(timer);

    if (!response.ok) {
      return res.status(502).json({
        error: 'Location lookup provider returned an error. Please enter your address manually.',
        code: 'GEOCODER_HTTP_ERROR',
        status: response.status,
      });
    }

    const payload = await response.json();
    if (!payload || payload.error) {
      return res.status(404).json({
        error: 'No street address found for your current coordinates. Please enter your address manually.',
        code: 'ADDRESS_NOT_FOUND',
      });
    }

    const addr = payload.address || {};

    const houseOrBuilding = pickFirst(addr.house_number, addr.house_name, addr.building);
    const road = pickFirst(addr.road, addr.pedestrian, addr.footway, addr.street, addr.path);
    const street = [houseOrBuilding, road].filter(Boolean).join(', ');

    const area = pickFirst(
      addr.suburb,
      addr.neighbourhood,
      addr.residential,
      addr.quarter,
      addr.city_district,
      addr.hamlet,
      addr.village,
      addr.town
    );

    const city = pickFirst(
      addr.city,
      addr.town,
      addr.municipality,
      addr.village,
      addr.state_district,
      addr.county
    );

    const state = pickFirst(addr.state, addr.region, addr.province);
    const pincode = normalizePincode(addr.postcode);
    const country = pickFirst(addr.country);

    return res.status(200).json({
      success: true,
      provider: 'openstreetmap_nominatim',
      coordinates: {
        lat: Number(lat.toFixed(6)),
        lon: Number(lon.toFixed(6)),
      },
      address: {
        area,
        street,
        city,
        state,
        pincode,
        country,
        displayName: pickFirst(payload.display_name),
      },
    });
  } catch (err) {
    clearTimeout(timer);
    const isTimeout = err?.name === 'AbortError';
    return res.status(isTimeout ? 504 : 502).json({
      error: isTimeout
        ? 'Location lookup timed out. Please try again or enter your address manually.'
        : 'Unable to reach the location lookup service. Please enter your address manually.',
      code: isTimeout ? 'GEOCODER_TIMEOUT' : 'GEOCODER_UNAVAILABLE',
    });
  }
}
