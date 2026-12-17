"use client";

import React, { useEffect, useMemo } from "react";
import { MapContainer, TileLayer, Marker, Polyline, Popup, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { RoutePoint } from "./useRouteDistance";

// Standard encoded polyline, 5 decimal places
const decodePolyline = (str: string): [number, number][] => {
  let index = 0, lat = 0, lng = 0;
  const out: [number, number][] = [];
  while (index < str.length) {
    let b, shift = 0, result = 0;
    do {
      b = str.charCodeAt(index++) - 63;
      result |= (b & 31) << shift;
      shift += 5;
    } while (b >= 32);
    lat += result & 1 ? ~(result >> 1) : result >> 1;
    shift = 0;
    result = 0;
    do {
      b = str.charCodeAt(index++) - 63;
      result |= (b & 31) << shift;
      shift += 5;
    } while (b >= 32);
    lng += result & 1 ? ~(result >> 1) : result >> 1;
    out.push([lat / 1e5, lng / 1e5]);
  }
  return out;
};
const CARTO_KEY = process.env.NEXT_PUBLIC_CARTO_KEY;
const TILE_URL = CARTO_KEY
  ? `https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key=${CARTO_KEY}`
  : "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

const numberIcon = (n: number, color: string) =>
  L.divIcon({
    className: "",
    html: `<div style="width:26px;height:26px;border-radius:50%;background:${color};color:#fff;font-weight:700;font-size:12px;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)">${n}</div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });

const FitBounds: React.FC<{ coords: [number, number][] }> = ({ coords }) => {
  const map = useMap();
  useEffect(() => {
    if (coords.length) map.fitBounds(L.latLngBounds(coords), { padding: [30, 30] });
  }, [coords, map]);
  return null;
};

const RouteMap: React.FC<{ points: RoutePoint[]; polyline?: string | null }> = ({
  points,
  polyline,
}) => {
  const road = useMemo(() => (polyline ? decodePolyline(polyline) : null), [polyline]);
  const straight = useMemo(
    () => points.map((p) => [p.lat, p.lng] as [number, number]),
    [points],
  );
  const line = road ?? straight;

  return (
    <MapContainer
      center={[20.59, 78.96]}
      zoom={5}
      style={{ height: 320, width: "100%" }}
      className="rounded-md"
    >
      {/* CARTO basemap (no key needed). OSM's public server was returning 403. */}
     <TileLayer
  attribution='&copy; OpenStreetMap contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
  url={TILE_URL}
  referrerPolicy="strict-origin-when-cross-origin"
/>
      <Polyline
        positions={line}
        pathOptions={road ? { color: "#9333ea", weight: 4 } : { color: "#9333ea", dashArray: "6 6" }}
      />
      {points.map((p, i) => (
        <Marker
          key={`${p.label}-${i}`}
          position={[p.lat, p.lng]}
          icon={numberIcon(
            i + 1,
            i === 0 ? "#16a34a" : i === points.length - 1 ? "#dc2626" : "#9333ea",
          )}
        >
          <Popup>{p.label}</Popup>
        </Marker>
      ))}
      <FitBounds coords={line} />
    </MapContainer>
  );
};

export default RouteMap;