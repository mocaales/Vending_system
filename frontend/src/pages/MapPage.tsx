import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";
import {
  publicApi,
  PublicMachine,
  publicProductsApi,
  PublicProduct,
  GatewayError,
} from "../api/client";
import { getErrorMessage } from "../api/errors";
import { formatDateTime } from "../format";
import AvailabilityPanel from "../components/AvailabilityPanel";
import PublicMachineList from "../components/PublicMachineList";

const availabilityText = (m: PublicMachine) =>
  m.available
    ? "Razpoložljiv"
    : m.serviceUntil
      ? `V servisu do ${formatDateTime(m.serviceUntil)}`
      : "V servisu";

// Haversine razdalja med dvema (lat, lon) točkama v kilometrih.
const km = (a: [number, number], b: [number, number]) => {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLon = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

const iconOptions = { iconUrl: markerIcon, iconRetinaUrl: markerIcon2x, shadowUrl: markerShadow };
const availableIcon = new L.Icon({
  ...iconOptions,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});
const unavailableIcon = new L.Icon({
  ...iconOptions,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  className: "marker-unavailable",
});

function FlyTo({ machine }: { machine?: PublicMachine }) {
  const map = useMap();
  useEffect(() => {
    if (machine) map.flyTo([machine.latitude, machine.longitude], 14);
  }, [machine, map]);
  return null;
}

export default function MapPage() {
  const [machines, setMachines] = useState<PublicMachine[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string>();

  // iskanje izdelka
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<PublicProduct[]>([]);
  const [chosenProduct, setChosenProduct] = useState<PublicProduct | null>(null);
  const [productMachineIds, setProductMachineIds] = useState<Set<string> | null>(null);
  const [productStatus, setProductStatus] = useState<"OK" | "UNAVAILABLE" | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [nearestId, setNearestId] = useState<string | null>(null);
  const [geolocationError, setGeolocationError] = useState<string | null>(null);
  const searchSeq = useRef(0);

  useEffect(() => {
    publicApi
      .machines()
      .then((res) => setMachines(res.items))
      .catch((err) => {
        setError(
          err instanceof GatewayError
            ? err.status === 429
              ? `Preveč zahtev. Poskusite znova čez ${err.retryAfter ? `${err.retryAfter} s` : "minuto"}.`
              : getErrorMessage(err.body.code)
            : "Napaka pri nalaganju.",
        );
      })
      .finally(() => setLoading(false));
  }, []);

  // Debounce 300 ms za iskanje izdelkov.
  useEffect(() => {
    if (!query.trim()) {
      setSuggestions([]);
      return;
    }
    const mine = ++searchSeq.current;
    const timer = setTimeout(() => {
      publicProductsApi
        .search(query.trim())
        .then((res) => mine === searchSeq.current && setSuggestions(res.items))
        .catch(() => mine === searchSeq.current && setSuggestions([]));
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  const chooseProduct = async (p: PublicProduct) => {
    setChosenProduct(p);
    setSuggestions([]);
    setQuery(p.name);
    setSearchError(null);
    setNearestId(null);
    try {
      const res = await publicProductsApi.machines(p.productId);
      setProductStatus(res.status);
      setProductMachineIds(res.items ? new Set(res.items.map((m) => m.machineId)) : null);
    } catch (err) {
      setSearchError(err instanceof GatewayError ? getErrorMessage(err.body.code) : "Napaka.");
      setProductStatus(null);
      setProductMachineIds(null);
    }
  };

  const clearProduct = () => {
    setChosenProduct(null);
    setProductMachineIds(null);
    setProductStatus(null);
    setNearestId(null);
    setQuery("");
    setSuggestions([]);
  };

  const filtered = useMemo(() => {
    if (!chosenProduct || !productMachineIds) return machines;
    return machines.filter((m) => productMachineIds.has(m.id));
  }, [machines, chosenProduct, productMachineIds]);

  const handleNearest = () => {
    setGeolocationError(null);
    if (!navigator.geolocation) {
      setGeolocationError("Vaš brskalnik ne podpira geolokacije.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const here: [number, number] = [pos.coords.latitude, pos.coords.longitude];
        const pool = filtered;
        if (pool.length === 0) return;
        let best = pool[0];
        let bestKm = km(here, [best.latitude, best.longitude]);
        for (const m of pool.slice(1)) {
          const d = km(here, [m.latitude, m.longitude]);
          if (d < bestKm) {
            best = m;
            bestKm = d;
          }
        }
        setNearestId(best.id);
        setSelectedId(best.id);
      },
      () => setGeolocationError("Dostop do lokacije zavrnjen."),
      { enableHighAccuracy: false, timeout: 8000 },
    );
  };

  const selected = filtered.find((m) => m.id === selectedId);

  return (
    <div className="page">
      <div className="page-header">
        <h1>Prodajni avtomati</h1>
        <nav className="nav">
          <Link to="/login">Prijava za operaterje</Link>
        </nav>
      </div>
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="form-group" style={{ position: "relative", maxWidth: 420 }}>
          <label htmlFor="map-search">Iskanje izdelka</label>
          <input
            id="map-search"
            type="search"
            value={query}
            placeholder="npr. mleko"
            onChange={(e) => {
              setQuery(e.target.value);
              if (chosenProduct) setChosenProduct(null);
              if (productMachineIds) {
                setProductMachineIds(null);
                setProductStatus(null);
              }
            }}
          />
          {suggestions.length > 0 && !chosenProduct && (
            <ul
              role="listbox"
              aria-label="Predlogi izdelkov"
              style={{
                position: "absolute",
                top: "100%",
                left: 0,
                right: 0,
                background: "var(--surface)",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius)",
                listStyle: "none",
                margin: 0,
                padding: 0,
                maxHeight: 220,
                overflowY: "auto",
                zIndex: 1000,
              }}
            >
              {suggestions.map((s) => (
                <li key={s.productId}>
                  <button
                    type="button"
                    className="ghost"
                    style={{ width: "100%", textAlign: "left", border: 0 }}
                    onClick={() => chooseProduct(s)}
                  >
                    <strong>{s.name}</strong>{" "}
                    <small style={{ color: "var(--text-secondary)" }}>{s.categoryName}</small>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex-row" style={{ marginTop: 8, gap: 8 }}>
          <button type="button" onClick={handleNearest} disabled={filtered.length === 0}>
            Najbližji
          </button>
          {chosenProduct && (
            <button type="button" className="ghost" onClick={clearProduct}>
              Počisti iskanje
            </button>
          )}
          {chosenProduct && productStatus === "OK" && (
            <span style={{ color: "var(--text-secondary)" }}>
              Najdeno {filtered.length} avtomatov z izdelkom »{chosenProduct.name}«.
            </span>
          )}
        </div>
        {productStatus === "UNAVAILABLE" && (
          <p role="status" className="alert alert-info">
            Podatki o razpoložljivosti izdelka trenutno niso na voljo.
          </p>
        )}
        {searchError && (
          <p role="alert" className="alert alert-error">
            {searchError}
          </p>
        )}
        {geolocationError && (
          <p role="status" className="alert alert-info">
            {geolocationError}
          </p>
        )}
      </div>

      {loading && <p>Nalagam ...</p>}
      {error && (
        <p role="alert" className="alert alert-error">
          {error}
        </p>
      )}
      {!loading && !error && (
        <>
          <div className="map-layout">
            <MapContainer
              center={[46.1512, 14.9955]}
              zoom={8}
              style={{ height: "60vh", width: "100%" }}
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/">OpenStreetMap</a>'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <FlyTo machine={selected} />
              {filtered.map((m) => (
                <Marker
                  key={m.id}
                  position={[m.latitude, m.longitude]}
                  icon={m.available ? availableIcon : unavailableIcon}
                  title={m.name}
                  alt={m.name}
                  keyboard
                  eventHandlers={{ click: () => setSelectedId(m.id) }}
                >
                  <Popup>
                    <strong>{m.name}</strong>
                    {m.id === nearestId && " (najbližji)"}
                    <br />
                    {m.address}
                    <br />
                    {availabilityText(m)}
                  </Popup>
                </Marker>
              ))}
            </MapContainer>
            <PublicMachineList
              machines={filtered}
              selectedId={selectedId}
              onSelect={setSelectedId}
              renderDetail={(m) => <AvailabilityPanel key={m.id} machine={m} />}
            />
          </div>
        </>
      )}
    </div>
  );
}
