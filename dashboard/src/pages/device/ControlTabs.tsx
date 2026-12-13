/** Commands and access control for one box. */
import { api, can, type DeviceDetail, type Me } from "../../lib/api";
import { Chip, Panel } from "../../components/ui";
import { useToast } from "../../components/Toasts";

const COMMANDS: { k: string; label: string; help: string; confirm?: string }[] = [
  { k: "leds_on", label: "Turn lights on", help: "For installers: the lights show the box status for a few minutes." },
  { k: "leds_off", label: "Turn lights off", help: "Saves power and keeps the box discreet." },
  { k: "wifi_window", label: "Open WiFi setup", help: "The box looks for the setup hotspot for 2 minutes." },
  { k: "flush_queue", label: "Send stored data now", help: "Uploads everything waiting on the memory card." },
  { k: "reboot", label: "Restart box", help: "Stored data is kept.", confirm: "Restart the box?" },
];

export function CommandsTab({ d, me }: { d: DeviceDetail; me: Me }) {
  const toast = useToast();
  if (!can(me.role, "command")) return <Panel title="Commands" icon="key"><p className="help">Your role cannot send commands.</p></Panel>;
  const send = (k: string, confirmText?: string) => {
    if (confirmText && !confirm(confirmText)) return;
    api.command(d.id, k).then(() => toast("Sent. The box runs it on its next upload (within a minute while driving; parked: next check-in)."))
      .catch((e) => toast(e.message, "bad"));
  };
  return (
    <Panel title="Commands" icon="key">
      <div className="action-list">
        {COMMANDS.map((c) => (
          <div className="action-row" key={c.k}>
            <button className="btn ghost" onClick={() => send(c.k, c.confirm)}>{c.label}</button>
            <span className="help">{c.help}</span>
          </div>
        ))}
      </div>
    </Panel>
  );
}

export function AccessTab({ d, me, reload }: { d: DeviceDetail; me: Me; reload: () => void }) {
  const toast = useToast();
  if (!can(me.role, "approve")) return <Panel title="Access" icon="key"><p className="help">Only administrators manage box access.</p></Panel>;
  const act = (f: () => Promise<unknown>, done: string, confirmText?: string) => {
    if (confirmText && !confirm(confirmText)) return;
    f().then(() => { toast(done); reload(); }).catch((e) => toast(e.message, "bad"));
  };
  const statusTone = d.status === "approved" ? "ok" : d.status === "pending" ? "warn" : "bad";
  return (
    <Panel title="Access" icon="key">
      <p className="help">Status <Chip tone={statusTone}>{d.status}</Chip> · access token {d.hasToken ? "issued" : "not issued"} (only a fingerprint of it is stored).</p>
      <div className="action-list">
        {d.status === "approved" && !d.hasToken && (
          <div className="action-row"><Chip tone="info">Approved</Chip><span className="help">Waiting for the box to collect its access (within a minute).</span></div>
        )}
        {d.status !== "approved" && (
          <div className="action-row"><button className="btn" onClick={() => act(() => api.approve(d.id), "Approved.")}>Approve box</button>
            <span className="help">The box receives its access at its next attempt (within a minute).</span></div>
        )}
        <div className="action-row"><button className="btn ghost" onClick={() => act(() => api.revoke(d.id), "Access token revoked.", "Revoke the token? The box will ask for a new one.")}>Revoke token</button>
          <span className="help">Use if a box or its SIM card is stolen, then reject it.</span></div>
        {d.status !== "rejected" && (
          <div className="action-row"><button className="btn danger" onClick={() => act(() => api.reject(d.id), "Box rejected.", "Reject this box? Its data will no longer be accepted.")}>Reject box</button>
            <span className="help">Stops accepting data from this box.</span></div>
        )}
      </div>
    </Panel>
  );
}
