import rateLimit from "express-rate-limit";
import { ApiError } from "../../utils/ApiError.js";
import { ApiResponse } from "../../utils/ApiResponse.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

const OLA = "https://api.olamaps.io";
const MAX_POINTS = 30;
const GEO_TTL = 24 * 60 * 60 * 1000;
const AUTO_TTL = 10 * 60 * 1000;

const geoCache = new Map();
const autoCache = new Map();

export const mapsLimiter = rateLimit({
  windowMs: 60_000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false,
});

const apiKey = () => {
  const key = process.env.OLA_MAPS_API_KEY;
  if (!key) throw new ApiError(500, "Maps API key is not configured");
  return key;
};

const cached = (cache, key) => {
  const hit = cache.get(key);
  return hit && hit.exp > Date.now() ? hit.value : undefined;
};

const geocode = async (text) => {
  const key = text.toLowerCase();
  const hit = cached(geoCache, key);
  if (hit !== undefined) return hit;

  const url = new URL(`${OLA}/places/v1/geocode`);
  url.searchParams.set("address", text);
  url.searchParams.set("api_key", apiKey());

  const res = await fetch(url);
  if (!res.ok) {
    console.error("Ola geocode failed:", res.status);
    throw new ApiError(502, "Maps service error");
  }
  const json = await res.json();
  const loc = json?.geocodingResults?.[0]?.geometry?.location;
  const value =
    loc && Number.isFinite(loc.lat) && Number.isFinite(loc.lng)
      ? { lat: loc.lat, lng: loc.lng }
      : null;

  if (value) geoCache.set(key, { value, exp: Date.now() + GEO_TTL });
  return value;
};

// POST /lead/route-distance   body: { points: string[] }  (in route order)
export const routeDistanceController = asyncHandler(async (req, res) => {
  const raw = Array.isArray(req.body?.points) ? req.body.points : [];
  const points = raw.map((p) => String(p ?? "").trim()).filter(Boolean);

  if (points.length < 2) throw new ApiError(400, "At least 2 addresses are required");
  if (points.length > MAX_POINTS)
    throw new ApiError(400, `Maximum ${MAX_POINTS} addresses allowed`);

  const coords = await Promise.all(points.map(geocode));
  const located = [];
  const unresolved = [];
  coords.forEach((c, i) =>
    c ? located.push({ label: points[i], ...c }) : unresolved.push(points[i]),
  );

  if (located.length < 2) {
    return res
      .status(200)
      .json(new ApiResponse(200, { distanceKm: null, points: located, unresolved }, "Not enough locatable addresses"));
  }

  const origin = located[0];
  const destination = located[located.length - 1];
  const waypoints = located.slice(1, -1);

  const url = new URL(`${OLA}/routing/v1/directions`);
  url.searchParams.set("origin", `${origin.lat},${origin.lng}`);
  url.searchParams.set("destination", `${destination.lat},${destination.lng}`);
  if (waypoints.length)
    url.searchParams.set("waypoints", waypoints.map((p) => `${p.lat},${p.lng}`).join("|"));
  url.searchParams.set("api_key", apiKey());

  const response = await fetch(url, { method: "POST" });
  const json = await response.json().catch(() => null);

  const legs = json?.routes?.[0]?.legs;
  const meters = Array.isArray(legs)
    ? legs.reduce((sum, l) => sum + (Number(l?.distance) || 0), 0)
    : 0;

  if (!response.ok || !meters) {
    console.error("Ola directions unexpected response:", response.status, JSON.stringify(json)?.slice(0, 500));
    throw new ApiError(502, "Could not calculate route distance");
  }

    return res.status(200).json(
    new ApiResponse(
      200,
      {
        distanceKm: Math.round(meters / 100) / 10,
        points: located,
        unresolved,
        polyline: json?.routes?.[0]?.overview_polyline ?? null,
      },
      "Route distance calculated",
    ),
  );
});

// GET /lead/places-autocomplete?q=sector 49&city=Noida
export const placesAutocompleteController = asyncHandler(async (req, res) => {
  const q = String(req.query.q ?? "").trim();
  const city = String(req.query.city ?? "").trim();

  if (q.length < 3) return res.status(200).json(new ApiResponse(200, [], "ok"));

  const input = city ? `${q}, ${city}` : q;
  const key = input.toLowerCase();
  const hit = cached(autoCache, key);
  if (hit) return res.status(200).json(new ApiResponse(200, hit, "ok"));

  const url = new URL(`${OLA}/places/v1/autocomplete`);
  url.searchParams.set("input", input);
  url.searchParams.set("api_key", apiKey());

  const response = await fetch(url);
  if (!response.ok) {
    console.error("Ola autocomplete failed:", response.status);
    throw new ApiError(502, "Maps service error");
  }
  const json = await response.json();
  const suggestions = (json?.predictions ?? [])
    .map((p) => p?.description)
    .filter(Boolean)
    .slice(0, 6);

  autoCache.set(key, { value: suggestions, exp: Date.now() + AUTO_TTL });
  return res.status(200).json(new ApiResponse(200, suggestions, "ok"));
});