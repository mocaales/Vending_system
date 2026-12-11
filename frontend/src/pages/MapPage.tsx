import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";
import { publicApi, PublicMachine, GatewayError } from "../api/client";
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

  const selected = machines.find((m) => m.id === selectedId);

  return (
    <div className="page">
      <div className="page-header">
        <h1>Prodajni avtomati</h1>
        <nav className="nav">
          <Link to="/login">Prijava za operaterje</Link>
        </nav>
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
              {machines.map((m) => (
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
                    <br />
                    {m.address}
                    <br />
                    {availabilityText(m)}
                  </Popup>
                </Marker>
              ))}
            </MapContainer>
            <PublicMachineList
              machines={machines}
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
