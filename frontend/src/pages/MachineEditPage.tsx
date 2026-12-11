import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { GatewayError, machinesApi, MachineOut } from "../api/client";
import { getErrorMessage } from "../api/errors";
import { useAuth } from "../auth/AuthContext";
import MachineForm from "../components/MachineForm";

export default function MachineEditPage() {
  const { canWrite } = useAuth();
  const { id = "" } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [machine, setMachine] = useState<MachineOut | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retired, setRetired] = useState(false);

  useEffect(() => {
    let current = true;
    machinesApi
      .get(id)
      .then((m) => current && setMachine(m))
      .catch((err) => {
        if (!current) return;
        setError(
          err instanceof GatewayError && err.status === 404
            ? "Avtomat ni najden."
            : err instanceof GatewayError
              ? getErrorMessage(err.body.code)
              : "Napaka.",
        );
      });
    return () => {
      current = false;
    };
  }, [id]);

  const isRetired = retired || machine?.status === "RETIRED";
  const readOnly = isRetired || !canWrite;

  return (
    <div className="page">
      <div className="page-header">
        <h1>Uredi avtomat</h1>
        <nav className="nav">
          <Link to="/machines">← Avtomati</Link>
        </nav>
      </div>
      {error && (
        <p role="alert" className="alert alert-error">
          {error}
        </p>
      )}
      {isRetired && (
        <p role="status" className="alert alert-info">
          Umaknjenega avtomata ni mogoče urejati.
        </p>
      )}
      {!canWrite && !isRetired && (
        <p role="status" className="alert alert-info">
          Za urejanje avtomatov potrebujete vlogo skrbnika (ADMIN).
        </p>
      )}
      {machine && (
        <MachineForm
          mode="edit"
          initial={machine}
          disabled={readOnly}
          onCancel={() => navigate("/machines")}
          onSubmit={async (data) => {
            try {
              await machinesApi.update(id, data);
            } catch (err) {
              if (err instanceof GatewayError && err.body.code === "MACHINE_RETIRED")
                setRetired(true);
              else throw err;
              return;
            }
            navigate("/machines", { state: { saved: true } });
          }}
        />
      )}
    </div>
  );
}
