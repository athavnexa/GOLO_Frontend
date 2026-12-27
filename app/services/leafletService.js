/**
 * Leaflet Geocoding and Location Service
 * Handles location search, reverse geocoding using OpenStreetMap Nominatim
 */

import { API_BASE_URL } from "../lib/api/core";;

const NOMINATIM_API_BASE = "https://nominatim.openstreetmap.org";

/**
 * Search for locations by address/place name
 * @param {string} query - Search query (e.g., "Kolhapur, Maharashtra")
 * @param {options} options - Optional parameters (limit, country, etc)
 * @returns {Promise<Array>} - Array of matching locations
 */
export async function searchLocations(query, options = {}) {
  if (!query || query.trim().length === 0) {
    console.log("❌ Empty search query");
    return [];
  }

  const searchQuery = query.toLowerCase();
  console.log("🔍 [searchLocations] Starting search for:", searchQuery);

  try {
    let formatted = [];

    // If scale is NOT provided, use Ola Maps backend proxy (cached in Redis)
    // Minimum 3 characters to avoid wasting API calls on partial typing.
    if (!options.scale && query.trim().length >= 3) {
      const olaController = new AbortController();
      const olaTimeoutId = setTimeout(() => olaController.abort(), 8000);
      try {
        const olaParams = new URLSearchParams({
          q: query.trim(),
          limit: String(options.limit || 6),
        });
        const olaUrl = `${API_BASE_URL}/regions/autocomplete?${olaParams.toString()}`;
        const olaResponse = await fetch(olaUrl, {
          headers: { Accept: "application/json" },
          signal: olaController.signal,
          mode: "cors",
        });
        clearTimeout(olaTimeoutId);

        if (olaResponse.ok) {
          const olaData = await olaResponse.json();
          if (Array.isArray(olaData) && olaData.length > 0) {
            return olaData;
          }
        }
      } catch (e) {
        clearTimeout(olaTimeoutId);
        console.warn("⚠️  [searchLocations] Ola Maps proxy failed, falling back", e);
      }
    }

    /* [ROLLBACK TO LEAFLET/NOMINATIM] Uncomment below and comment out the Ola Maps block above to switch back.
    if (!options.scale) {
      const nomController = new AbortController();
      const nomTimeoutId = setTimeout(() => nomController.abort(), 10000);
      try {
        const nomParams = new URLSearchParams({
          q: query,
          format: 'json',
          addressdetails: 1,
          limit: options.limit || 8,
          countrycodes: options.country || 'in',
        });
        const nomUrl = `${NOMINATIM_API_BASE}/search?${nomParams.toString()}`;

        const nomResponse = await fetch(nomUrl, {
          headers: {
            "Accept": "application/json",
            "User-Agent": "AjuBaju-App/1.0",
          },
          signal: nomController.signal,
        });
        clearTimeout(nomTimeoutId);

        if (nomResponse.ok) {
          const data = await nomResponse.json();
          if (data && data.length > 0) {
            formatted = data.map((item, index) => {
              const rawName = item.name || item.display_name.split(',')[0];
              return {
                id: `nominatim_${item.place_id || index}`,
                name: rawName,
                displayName: item.display_name,
                coordinates: { lat: parseFloat(item.lat), lng: parseFloat(item.lon) },
                address: item.display_name,
                population: 0,
                dailyRate: 0,
                type: item.type || item.class || 'area'
              };
            });
            return formatted;
          }
        }
      } catch (e) {
        clearTimeout(nomTimeoutId);
        console.warn("⚠️  [searchLocations] Nominatim failed, falling back to backend API", e);
      }
    }
    */

    const params = new URLSearchParams({
      q: query,
    });
    
    if (options.scale) {
      params.append('scale', options.scale);
    }

    // Call our backend API which proxies to GeoNames
    const url = `${API_BASE_URL}/regions/search?${params.toString()}`;

    
    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
      console.warn("⏱️ [searchLocations] Request timeout triggered");
      controller.abort();
    }, 10000); // 10 second timeout

    const response = await fetch(url, {
      headers: {
        "Accept": "application/json",
      },
      signal: controller.signal,
      mode: 'cors',
    });

    clearTimeout(timeoutId);



    if (!response.ok) {
      console.error("❌ [searchLocations] API error - Status:", response.status, response.statusText);
      return getLocalSearchResults(query, options.scale); // Fallback to local search
    }

    const data = await response.json();
    console.log("✅ [searchLocations] Got", data?.length || 0, "results from API");
    
    if (!data || data.length === 0) {
      console.log("⚠️  [searchLocations] No results from API, trying local search");
      return getLocalSearchResults(query, options.scale);
    }
    
    // Our backend already formats the results nicely
    formatted = data.map((item, index) => ({
      id: `geonames_${index}`,
      name: item.name,
      displayName: item.displayName,
      coordinates: { lat: item.lat, lng: item.lng },
      address: item.displayName,
      population: item.population,
      dailyRate: item.dailyRate,
      type: item.type
    }));
    

    return formatted;
  } catch (error) {
    console.error("❌ [searchLocations] Exception caught:", {
      name: error?.name,
      message: error?.message,
      code: error?.code,
    });
    
    if (error.name === 'AbortError') {
      console.warn("⏱️ [searchLocations] Request was aborted (timeout)");
    }
    
    console.log("🔄 [searchLocations] Falling back to local search");
    return getLocalSearchResults(query, options.scale);
  }
}

function calculateFallbackBannerRate(population) {
  if (!population || population < 50000) return 200;
  if (population < 100000) return 300;
  if (population < 200000) return 500;
  if (population < 500000) return 800;
  if (population < 1000000) return 1200;
  if (population < 5000000) return 2000;
  return 3000;
}

/**
 * Fallback local search with bucket-aware population & dailyRate for common Indian locations
 */
function getLocalSearchResults(query, scale = null) {
  const q = query.toLowerCase().trim().replace(/\s+district$/i, '');
  console.log("🏠 [getLocalSearchResults] Using local fallback for:", q, "scale:", scale);

  const indianDistricts = [
    { name: 'Kolhapur District', displayName: 'Kolhapur District, Maharashtra, India', aliases: ['kolhapur', 'kholapur'], lat: 16.7050, lng: 74.2433, population: 3876001 },
    { name: 'Sangli District', displayName: 'Sangli District, Maharashtra, India', aliases: ['sangli'], lat: 16.8524, lng: 74.5815, population: 2822143 },
    { name: 'Satara District', displayName: 'Satara District, Maharashtra, India', aliases: ['satara'], lat: 17.6805, lng: 73.9916, population: 3003741 },
    { name: 'Pune District', displayName: 'Pune District, Maharashtra, India', aliases: ['pune', 'poona'], lat: 18.5204, lng: 73.8567, population: 9429408 },
    { name: 'Mumbai District', displayName: 'Mumbai District, Maharashtra, India', aliases: ['mumbai', 'bombay'], lat: 19.0760, lng: 72.8777, population: 12442373 },
    { name: 'Solapur District', displayName: 'Solapur District, Maharashtra, India', aliases: ['solapur'], lat: 17.6599, lng: 75.9064, population: 4317756 },
    { name: 'Nashik District', displayName: 'Nashik District, Maharashtra, India', aliases: ['nashik', 'nasik'], lat: 20.0110, lng: 73.7898, population: 6107187 },
    { name: 'Nagpur District', displayName: 'Nagpur District, Maharashtra, India', aliases: ['nagpur'], lat: 21.1458, lng: 79.0882, population: 4653570 },
    { name: 'Belagavi District', displayName: 'Belagavi District, Karnataka, India', aliases: ['belagavi', 'belgaum'], lat: 15.8497, lng: 74.4977, population: 4779661 },
  ];

  const indianCities = [
    { name: 'Kolhapur', displayName: 'Kolhapur, Maharashtra, India', aliases: ['kolhapur', 'kholapur', 'kolhapur city'], lat: 16.7050, lng: 74.2433, population: 549283 },
    { name: 'Pune', displayName: 'Pune, Maharashtra, India', aliases: ['pune', 'poona'], lat: 18.5204, lng: 73.8567, population: 3124458 },
    { name: 'Mumbai', displayName: 'Mumbai, Maharashtra, India', aliases: ['mumbai', 'bombay'], lat: 19.0760, lng: 72.8777, population: 12442373 },
    { name: 'Sangli', displayName: 'Sangli, Maharashtra, India', aliases: ['sangli'], lat: 16.8524, lng: 74.5815, population: 502778 },
    { name: 'Ichalkaranji', displayName: 'Ichalkaranji, Maharashtra, India', aliases: ['ichalkaranji'], lat: 16.6987, lng: 74.4685, population: 287570 },
    { name: 'Solapur', displayName: 'Solapur, Maharashtra, India', aliases: ['solapur'], lat: 17.6599, lng: 75.9064, population: 951558 },
    { name: 'Nashik', displayName: 'Nashik, Maharashtra, India', aliases: ['nashik', 'nasik'], lat: 20.0110, lng: 73.7898, population: 1486053 },
    { name: 'Satara', displayName: 'Satara, Maharashtra, India', aliases: ['satara'], lat: 17.6805, lng: 73.9916, population: 120161 },
    { name: 'Miraj', displayName: 'Miraj, Maharashtra, India', aliases: ['miraj'], lat: 16.8735, lng: 74.6465, population: 190000 },
    { name: 'Jaysingpur', displayName: 'Jaysingpur, Maharashtra, India', aliases: ['jaysingpur'], lat: 16.7797, lng: 74.5576, population: 43000 },
    { name: 'Karad', displayName: 'Karad, Maharashtra, India', aliases: ['karad'], lat: 17.2855, lng: 74.1839, population: 84000 },
    { name: 'Kagal', displayName: 'Kagal, Maharashtra, India', aliases: ['kagal'], lat: 16.5772, lng: 74.2647, population: 32845 },
    { name: 'Gadhinglaj', displayName: 'Gadhinglaj, Maharashtra, India', aliases: ['gadhinglaj'], lat: 16.2272, lng: 74.3489, population: 79997 },
    { name: 'Warananagar', displayName: 'Warananagar, Maharashtra, India', aliases: ['warananagar'], lat: 16.8964, lng: 74.1989, population: 25000 },
  ];

  const sourcePool = scale === 'District' ? indianDistricts : indianCities;
  const scaleFiltered = sourcePool.filter((place) => {
    if (scale === 'Town') return place.population < 100000;
    if (scale === 'City') return place.population >= 100000;
    return true;
  });

  // Filter locations that match the query across name, display name, or aliases
  const matches = scaleFiltered.filter(city => {
    const searchable = [city.name, city.displayName, ...(city.aliases || [])].join(" ").toLowerCase();
    return searchable.includes(q);
  });
  
  console.log("📍 [getLocalSearchResults] Found", matches.length, "local matches");
  
  // Format results
  return matches.map((city, index) => ({
    id: `local_${index}`,
    name: city.name,
    displayName: city.displayName,
    coordinates: {
      lat: city.lat,
      lng: city.lng,
    },
    address: city.displayName,
    population: city.population,
    dailyRate: calculateFallbackBannerRate(city.population),
    type: scale || 'area',
    isLocal: true,
  }));
}

/**
 * Reverse geocoding - Get location details from coordinates
 * @param {number} lng - Longitude
 * @param {number} lat - Latitude
 * @returns {Promise<object>} - Location details
 */
export async function reverseGeocode(lng, lat) {
  if (lng === null || lat === null || isNaN(lng) || isNaN(lat)) {
    return null;
  }

  // Primary: Ola Maps backend proxy (Redis-cached, API key stays server-side)
  const olaController = new AbortController();
  const olaTimeoutId = setTimeout(() => olaController.abort(), 8000);
  try {
    const olaParams = new URLSearchParams({
      lat: String(lat),
      lng: String(lng),
    });
    const olaUrl = `${API_BASE_URL}/regions/reverse?${olaParams.toString()}`;
    const olaResponse = await fetch(olaUrl, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: olaController.signal,
      mode: "cors",
    });
    clearTimeout(olaTimeoutId);

    if (olaResponse.ok) {
      const olaData = await olaResponse.json();
      if (olaData && (olaData.label || olaData.city || olaData.displayName)) {
        return olaData;
      }
    }
    return null;
  } catch (error) {
    clearTimeout(olaTimeoutId);
    if (error.name === "AbortError") {
      console.warn("⏱️ Ola Maps reverse geocoding timeout");
    }
    return null;
  }

  /* [ROLLBACK TO LEAFLET/NOMINATIM] Uncomment below and comment out the Ola Maps block above to switch back.
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  try {
    const params = new URLSearchParams({
      format: "json",
      lat: lat,
      lon: lng,
      zoom: 18,
      addressdetails: 1,
      "accept-language": "en",
    });

    const url = `${NOMINATIM_API_BASE}/reverse?${params.toString()}`;
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        "Accept": "application/json",
        "User-Agent": "AjuBaju-App/1.0",
      },
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      return null;
    }

    const data = await response.json();
    if (data && data.address) {
      return formatLocationDetails(data);
    }

    return null;
  } catch (error) {
    clearTimeout(timeoutId);
    if (error.name === 'AbortError') {
      console.warn("⏱️ Reverse geocoding timeout");
    }
    return null;
  }
  */
}

/**
 * Fallback to IP-based location if GPS is unavailable or blocked
 * @returns {Promise<object|null>}
 */
export async function getIpLocation() {
  try {
    const res = await fetch("http://ip-api.com/json/", { signal: AbortSignal.timeout(4000) });
    if (res.ok) {
      const data = await res.json();
      if (data && data.city) {
        return {
          city: data.city,
          label: data.regionName ? `${data.city}, ${data.regionName}` : data.city,
          displayName: `${data.city}, ${data.regionName || ''}, ${data.country || 'India'}`,
          coordinates: { lat: data.lat, lng: data.lon },
        };
      }
    }
  } catch (e) {}

  try {
    const res2 = await fetch("https://ipapi.co/json/", { signal: AbortSignal.timeout(4000) });
    if (res2.ok) {
      const data2 = await res2.json();
      if (data2 && data2.city) {
        return {
          city: data2.city,
          label: data2.region ? `${data2.city}, ${data2.region}` : data2.city,
          displayName: `${data2.city}, ${data2.region || ''}, ${data2.country_name || 'India'}`,
          coordinates: { lat: data2.latitude, lng: data2.longitude },
        };
      }
    }
  } catch (e) {}

  return null;
}

/**
 * Format search results from Nominatim API
 * @param {Array} results - Raw results from Nominatim
 * @returns {Array} - Formatted location objects
 */
function formatSearchResults(results) {
  return results.map((result, index) => {
    const address = result.address || {};
    return {
      id: `${result.osm_id}_${index}`,
      name: result.name || result.display_name.split(",")[0],
      displayName: result.display_name,
      coordinates: {
        lat: parseFloat(result.lat),
        lng: parseFloat(result.lon),
      },
      address: result.display_name,
      context: {
        place: result.name || "",
        district: address.district || address.county || "",
        region: address.state || address.province || "",
        country: address.country || "",
      },
    };
  });
}

/**
 * Format detailed location from reverse geocoding
 * @param {object} data - Response from Nominatim
 * @returns {object} - Formatted location details
 */
function formatLocationDetails(data) {
  const address = data.address || {};
  const city =
    address.city ||
    address.town ||
    address.village ||
    address.county ||
    address.state_district ||
    "";
  const area =
    address.suburb ||
    address.residential ||
    address.neighbourhood ||
    address.road ||
    data.name ||
    "";
  return {
    id: data.osm_id,
    name: area || data.name || address.house_number || city || "",
    displayName: data.display_name,
    city: city,
    area: area,
    addressDetails: address,
    coordinates: {
      lat: parseFloat(data.lat),
      lng: parseFloat(data.lon),
    },
    address: data.display_name,
    type: data.osm_type,
  };
}

/**
 * Validate coordinates
 * @param {number} lat - Latitude
 * @param {number} lng - Longitude
 * @returns {boolean} - True if valid
 */
export function validateCoordinates(lat, lng) {
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/**
 * Get center coordinates for India (default center)
 * @returns {object} - Default center coordinates
 */
export function getIndiaCenter() {
  return {
    lat: 20.5937,
    lng: 78.9629,
  };
}

/**
 * Calculate distance between two coordinates (Haversine formula)
 * @param {number} lat1 - Latitude of first point
 * @param {number} lon1 - Longitude of first point
 * @param {number} lat2 - Latitude of second point
 * @param {number} lon2 - Longitude of second point
 * @returns {number} - Distance in kilometers
 */
export function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371; // Earth's radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}
