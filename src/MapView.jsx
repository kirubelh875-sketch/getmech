/* Real interactive map — Leaflet + OpenStreetMap (no API key needed).
   Shows real Addis Ababa tiles, GPS location, mechanic markers, and a
   live-moving mechanic during tracking. */
import { useEffect } from "react";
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

/**
 * props:
 *  driverPos {lat,lng} — the customer's position
 *  mechanics [{id,name,pos,area,rating}] — pins
 *  activeMech — the mechanic on the job (highlighted)
 *  progress 0..1 — how far the active mechanic has travelled toward the driver
 *  onPick(latlng) — if set, clicking the map moves the driver pin
 *  height — css height (default 280)
 */
export default function MapView({ driverPos, mechanics = [], activeMech, mechPos, progress = 0, onPick, height = 280, zoom = 13 }) {
  const center = driverPos || ADDIS_CENTER;
  const moving = activeMech
    ? mechPos || {
        lat: activeMech.pos.lat + (driverPos.lat - activeMech.pos.lat) * progress,
        lng: activeMech.pos.lng + (driverPos.lng - activeMech.pos.lng) * progress,
      }
    : null;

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
              positions={[[moving.lat, moving.lng], [driverPos.lat, driverPos.lng]]}
              pathOptions={{ color: ORANGE, dashArray: "8 8", weight: 3 }}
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
