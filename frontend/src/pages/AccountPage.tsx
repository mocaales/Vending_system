import { FormEvent, useState } from "react";
import { Link } from "react-router-dom";
import { authApi, GatewayError } from "../api/client";
import { getErrorMessage } from "../api/errors";
import { useAuth } from "../auth/AuthContext";
export default function AccountPage() {
  const { operator, setSessionToken } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    setError(null);
    setFields({});
    setSuccess(false);
    if (data.get("newPassword") !== data.get("confirmation")) {
      setFields({ confirmation: "Gesli se ne ujemata." });
      return;
    }
    setBusy(true);
    try {
      const token = await authApi.changePassword(
        String(data.get("currentPassword")),
        String(data.get("newPassword")),
      );
      setSessionToken(token);
      setSuccess(true);
      form.reset();
    } catch (err) {
      if (err instanceof GatewayError && err.status === 422) {
        const errors: Record<string, string> = {};
        for (const detail of err.body.details ?? [])
          errors[detail.field] =
            detail.field === "currentPassword"
              ? "Trenutno geslo ni pravilno."
              : detail.field === "newPassword"
                ? "Novo geslo mora imeti 12–128 znakov."
                : "Neveljavna vrednost.";
        setFields(errors);
        if (!Object.keys(errors).length) setError(getErrorMessage(err.body.code));
      } else
        setError(
          err instanceof GatewayError
            ? getErrorMessage(err.body.code)
            : "Napaka pri povezavi s strežnikom.",
        );
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="page" style={{ maxWidth: 560 }}>
      <div className="page-header">
        <h1>Moj račun</h1>
        <nav className="nav">
          <Link to="/">← Nadzorna plošča</Link>
        </nav>
      </div>
      <p>{operator?.name}</p>
      <p style={{ marginBottom: 24 }}>{operator?.email}</p>
      <div className="card">
        <h2 style={{ marginBottom: 16 }}>Sprememba gesla</h2>
        <form onSubmit={submit}>
          {[
            { name: "currentPassword", label: "Trenutno geslo", autoComplete: "current-password" },
            { name: "newPassword", label: "Novo geslo", autoComplete: "new-password" },
            { name: "confirmation", label: "Ponovi novo geslo", autoComplete: "new-password" },
          ].map((field) => (
            <div className="form-group" key={field.name}>
              <label htmlFor={field.name}>{field.label}</label>
              <input
                id={field.name}
                name={field.name}
                type="password"
                autoComplete={field.autoComplete}
                required
                minLength={field.name === "currentPassword" ? undefined : 12}
                maxLength={128}
                aria-invalid={!!fields[field.name]}
                aria-describedby={fields[field.name] ? `${field.name}-error` : undefined}
              />
              {fields[field.name] && (
                <p id={`${field.name}-error`} role="alert">
                  {fields[field.name]}
                </p>
              )}
            </div>
          ))}
          {error && (
            <div role="alert" className="alert alert-error">
              {error}
            </div>
          )}
          {success && (
            <div role="status" className="alert alert-success">
              Geslo je spremenjeno.
            </div>
          )}
          <button className="primary" disabled={busy}>
            {busy ? "Shranjujem …" : "Spremeni geslo"}
          </button>
        </form>
      </div>
    </div>
  );
}
