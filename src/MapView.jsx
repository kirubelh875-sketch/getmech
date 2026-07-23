/* Real interactive map — Leaflet + OpenStreetMap (no API key needed).
   Shows real Addis Ababa tiles, GPS location, mechanic markers, a
   live-moving mechanic during tracking, smoothly animated between GPS
   pings, and a real road-following route via OSRM (free, no API key —
   https://project-osrm.org). Falls back to a straight dashed line if
   the routing request fails or hasn't loaded yet. */
import { useEffect, useRef, useState } from "react";
import { MapContainer, TileLayer, Marker, Polyline, Popup, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { G, ORANGE, ADDIS_CENTER } from "./data.js";

const emojiIcon = (emoji, size = 30, ring) =>
  L.divIcon({
    className: "",
    html: `<div style="font-size:${size * 0.62}px;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;background:white;border:3px solid ${ring};border-radius:50%;box-shadow:0 2px 8px rgba(0,0,0,.25)">${emoji}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });

const carIcon = emojiIcon("🚗", 36, G);
const mechIcon = emojiIcon("🔧", 30, "#9CBFB0");
const activeMechIcon = emojiIcon("🔧", 36, ORANGE);

function Recenter({ center, zoom }) {
  const map = useMap();
  useEffect(() => {
    if (center) map.setView([center.lat, center.lng], zoom ?? map.getZoom(), { animate: true });
  }, [center?.lat, center?.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

/* Smoothly glides from the last known position to a new one over
   `duration` ms whenever `target` changes, instead of the marker
   jumping between GPS pings. */
function useAnimatedPosition(target, duration = 2500) {
  const [pos, setPos] = useState(target);
  const fromRef = useRef(target);
  const rafRef = useRef(null);
  useEffect(() => {
    if (!target) return;
    const from = fromRef.current || target;
    const start = performance.now();
    cancelAnimationFrame(rafRef.current);
    function step(now) {
      const p = Math.min(1, (now - start) / duration);
      setPos({ lat: from.lat + (target.lat - from.lat) * p, lng: from.lng + (target.lng - from.lng) * p });
      if (p < 1) rafRef.current = requestAnimationFrame(step);
      else fromRef.current = target;
    }
    rafRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafRef.current);
  }, [target?.lat, target?.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  return pos;
}

/* Fetches an actual road-following path between two points from OSRM's
   free public routing server. Coordinates are rounded before use as a
   dependency so tiny GPS jitter doesn't re-fetch on every ping. */
function useRoadRoute(from, to) {
  const [route, setRoute] = useState(null);
  const fromKey = from ? `${from.lat.toFixed(3)},${from.lng.toFixed(3)}` : null;
  const toKey = to ? `${to.lat.toFixed(3)},${to.lng.toFixed(3)}` : null;
  useEffect(() => {
    if (!from || !to) { setRoute(null); return; }
    let cancelled = false;
    const url = `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;
    fetch(url)
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        const coords = data?.routes?.[0]?.geometry?.coordinates;
        setRoute(coords ? coords.map(([lng, lat]) => [lat, lng]) : null);
      })
      .catch(() => { if (!cancelled) setRoute(null); });
    return () => { cancelled = true; };
  }, [fromKey, toKey]); // eslint-disable-line react-hooks/exhaustive-deps
  return route;
}

/**
 * props:
 *  driverPos {lat,lng} — the customer's position
 *  mechanics [{id,name,pos,area,rating}] — pins
 *  activeMech — the mechanic on the job (highlighted)
 *  mechPos {lat,lng} — the mechanic's live GPS position, if known
 *  progress 0..1 — fallback position along the route if mechPos isn't known yet
 *  onPick(latlng) — if set, clicking the map moves the driver pin
 *  height — css height (default 280)
 */
export default function MapView({ driverPos, mechanics = [], activeMech, mechPos, progress = 0, onPick, height = 280, zoom = 13 }) {
  const center = driverPos || ADDIS_CENTER;
  const rawTarget = activeMech
    ? mechPos || {
        lat: activeMech.pos.lat + (driverPos.lat - activeMech.pos.lat) * progress,
        lng: activeMech.pos.lng + (driverPos.lng - activeMech.pos.lng) * progress,
      }
    : null;
  const moving = useAnimatedPosition(rawTarget);
  const roadRoute = useRoadRoute(activeMech ? rawTarget : null, driverPos);

  return (
    <div className="rounded-2xl overflow-hidden border-2" style={{ borderColor: "#E3EFEA", height }}>
      <MapContainer center={[center.lat, center.lng]} zoom={zoom} style={{ height: "100%", width: "100%" }} scrollWheelZoom>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Recenter center={driverPos} zoom={zoom} />
        {onPick && <ClickCatcher onPick={onPick} />}

        {driverPos && (
          <Marker position={[driverPos.lat, driverPos.lng]} icon={carIcon}>
            <Popup>You are here</Popup>
          </Marker>
        )}

        {mechanics
          .filter((m) => !activeMech || m.id !== activeMech.id)
          .map((m) => (
            <Marker key={m.id} position={[m.pos.lat, m.pos.lng]} icon={mechIcon}>
              <Popup>
                <b>{m.name}</b>
                <br />★ {m.rating} · {m.area}
              </Popup>
            </Marker>
          ))}

        {activeMech && moving && (
          <>
            <Polyline
              positions={roadRoute || [[moving.lat, moving.lng], [driverPos.lat, driverPos.lng]]}
              pathOptions={roadRoute ? { color: ORANGE, weight: 4, opacity: 0.85 } : { color: ORANGE, dashArray: "8 8", weight: 3 }}
            />
            <Marker position={[moving.lat, moving.lng]} icon={activeMechIcon}>
              <Popup><b>{activeMech.name}</b> — on the way</Popup>
            </Marker>
          </>
        )}
      </MapContainer>
    </div>
  );
}

function ClickCatcher({ onPick }) {
  const map = useMap();
  useEffect(() => {
    const h = (e) => onPick({ lat: e.latlng.lat, lng: e.latlng.lng });
    map.on("click", h);
    return () => map.off("click", h);
  }, [map, onPick]);
  return null;
}
