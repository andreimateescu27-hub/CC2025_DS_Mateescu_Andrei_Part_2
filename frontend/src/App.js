import React, { useEffect, useMemo, useState } from "react";
import { useAuth } from "react-oidc-context";
import { API_BASE } from "./config";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  BarChart,
  Bar,
} from "recharts";

function toNumber(x) {
  if (x === null || x === undefined) return null;
  const n = typeof x === "number" ? x : parseFloat(String(x));
  return Number.isFinite(n) ? n : null;
}

function formatTs(ts) {
  // simple label
  if (!ts) return "";
  return ts.replace("T", " ").replace("Z", "");
}

function DeviceCharts({ device }) {
  // device = {device_id, records:[{timestamp,kwh,location}], summary:{...}}
  const series = (device.records || [])
      .map((r) => ({
        timestamp: r.timestamp,
        t: formatTs(r.timestamp),
        kwh: toNumber(r.kwh),
        location: r.location,
      }))
      // sort by timestamp (important!)
      .sort((a, b) => (a.timestamp < b.timestamp ? -1 : a.timestamp > b.timestamp ? 1 : 0));

  const summaryData = [
    {
      name: device.device_id,
      total_kwh: toNumber(device.summary?.total_kwh),
      avg_kwh: toNumber(device.summary?.avg_kwh),
    },
  ];

  return (
      <div style={{ border: "1px solid #ddd", borderRadius: 10, padding: 16, marginTop: 16 }}>
        <h3 style={{ marginTop: 0 }}>Device {device.device_id}</h3>
        <div style={{ color: "#555", fontSize: 14, marginBottom: 10 }}>
          Window: {device.time_window?.from} → {device.time_window?.to} | Generated:{" "}
          {device.generation_timestamp}
        </div>

        <div style={{ width: "100%", height: 260 }}>
          <ResponsiveContainer>
            <LineChart data={series}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="t" tick={{ fontSize: 12 }} />
              <YAxis />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="kwh" name="kWh" dot />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div style={{ width: "100%", height: 220, marginTop: 10 }}>
          <ResponsiveContainer>
            <BarChart data={summaryData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar dataKey="total_kwh" name="Total kWh" />
              <Bar dataKey="avg_kwh" name="Avg kWh" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
  );
}

export default function App() {
  const auth = useAuth();

  const [profile, setProfile] = useState(null);
  const [dataResp, setDataResp] = useState(null);
  const [error, setError] = useState("");

  const idToken = auth.user?.id_token;

  const isLoggedIn = auth.isAuthenticated && !!idToken;

  const devices = useMemo(() => {
    if (!dataResp) return [];
    // admin response: { role, count, data:[deviceJson,...] }
    // user response: { role, device_id, data:{deviceJson} }
    if (Array.isArray(dataResp.data)) return dataResp.data;
    if (dataResp.data && dataResp.data.device_id) return [dataResp.data];
    return [];
  }, [dataResp]);

  async function callApi(path) {
    const url = `${API_BASE}${path}`;
    const res = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      json = { raw: text };
    }
    if (!res.ok) {
      throw new Error(`${res.status} ${res.statusText}: ${JSON.stringify(json)}`);
    }
    return json;
  }

  useEffect(() => {
    if (!isLoggedIn) return;

    (async () => {
      try {
        setError("");
        const p = await callApi("/api/profile");
        setProfile(p);

        const d = await callApi("/api/data");
        setDataResp(d);
      } catch (e) {
        setError(String(e.message || e));
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoggedIn]);

  const role = profile?.role;

  return (
      <div style={{ maxWidth: 1000, margin: "30px auto", padding: "0 16px" }}>
        <h2>Energy Dashboard</h2>

        {!auth.isAuthenticated && (
            <button onClick={() => auth.signinRedirect()}>Sign in</button>
        )}

        {auth.isAuthenticated && (
            <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
              <button onClick={() => auth.removeUser()}>Local Sign out</button>
              <button onClick={() => auth.signoutRedirect()}>Cognito Sign out</button>
            </div>
        )}

        <div style={{ marginTop: 16, padding: 12, background: "#f7f7f7", borderRadius: 10 }}>
          <div><b>Auth status:</b> {auth.isAuthenticated ? "Authenticated" : "Not authenticated"}</div>
          {profile && (
              <div style={{ marginTop: 8 }}>
                <b>Role:</b> {profile.role}{" "}
                {profile.device_id ? (
                    <>
                      | <b>Device:</b> {profile.device_id}
                    </>
                ) : null}
              </div>
          )}
          {error && (
              <div style={{ marginTop: 8, color: "crimson" }}>
                <b>Error:</b> {error}
              </div>
          )}
        </div>

        {auth.isAuthenticated && !dataResp && !error && <div style={{ marginTop: 16 }}>Loading data...</div>}

        {dataResp && (
            <>
              <div style={{ marginTop: 16 }}>
                <b>/api/data:</b> role={dataResp.role}{" "}
                {typeof dataResp.count === "number" ? `| devices=${dataResp.count}` : ""}
              </div>

              {/* Admin sees all devices; user sees only their one (backend already filters) */}
              {devices.map((dev) => (
                  <DeviceCharts key={dev.device_id} device={dev} />
              ))}
            </>
        )}

        {/* Optional: show raw token for debugging */}
        {auth.isAuthenticated && (
            <details style={{ marginTop: 20 }}>
              <summary>Show ID token</summary>
              <pre style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
            {idToken}
          </pre>
            </details>
        )}
      </div>
  );
}
