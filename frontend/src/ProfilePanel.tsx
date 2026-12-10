import { useState } from "react";
import { api } from "./api";
import { usePoll } from "./hooks";

export function ProfilePanel() {
  const { data, error, reload } = usePoll(() => api.profileInspect(), 5000);
  const [message, setMessage] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const importFile = async (file: File) => {
    try {
      setImportError(null); setMessage(null);
      const body = JSON.parse(await file.text());
      const r = await api.importProfile(body);
      setMessage(`imported ${r.inspect.profile_id}`);
      await reload();
    } catch (e) {
      setImportError(e instanceof Error ? e.message : "import failed");
    }
  };

  if (error) return <p className="error">Profile: {error}</p>;
  if (!data) return <p>Loading profile...</p>;

  return (
    <section>
      <h2>Hardware profile</h2>
      <p className="sub">
        {data.profile_id} (schema v{data.schema_version}) - {data.verified ? "physically verified" : "not physically verified"}
      </p>

      <div className="row">
        <button className="button" onClick={async () => {
          try {
            setExportError(null);
            await api.downloadProfile();
          } catch (e) {
            setExportError(e instanceof Error ? e.message : "export failed");
          }
        }}>Export JSON</button>
        <label className="button">
          Import JSON
          <input type="file" accept="application/json" hidden
                 onChange={(e) => e.target.files?.[0] && importFile(e.target.files[0])} />
        </label>
      </div>
      {exportError && <p className="banner bad" role="alert">Export: {exportError}</p>}
      {message && <p className="banner">{message}</p>}
      {importError && <p className="error">{importError}</p>}

      <div className="grid-2">
        <div className="panel">
          <h3>Evidence levels</h3>
          <div className="table-wrap"><table>
            <thead><tr><th>Level</th><th>Blocks</th></tr></thead>
            <tbody>
              {Object.entries(data.sources).map(([src, blocks]) => (
                <tr key={src}>
                  <td><span className={`src src-${src}`}>{src}</span></td>
                  <td className="small">{blocks.join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
        <div className="panel">
          <h3>Validation</h3>
          <ul className="warnings">
            {data.warnings.length === 0
              ? <li className="dim">No warnings.</li>
              : data.warnings.map((w) => <li key={w}>{w}</li>)}
          </ul>
          <p className="small dim">
            {data.cards.mapped_sensors} of {data.cards.registers} registers mapped;
            {" "}verified=true is rejected unless every block is physically_verified.
          </p>
        </div>
      </div>
    </section>
  );
}
