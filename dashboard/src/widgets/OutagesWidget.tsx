/** When the vehicle was offline, for how long, the probable reason, and whether data was saved. */
import type { WidgetProps } from "./types";
import { useOutages, useTick } from "./data";
import { dateTime, duration } from "../lib/format";
import { Empty } from "../components/ui";
import { Icon, type IconName } from "../components/Icon";

const CAUSE_ICON: Record<string, IconName> = {
  power_cut: "power", crash_restart: "alert", box_hang: "alert", parked_no_records: "car",
  no_sim: "signal", no_coverage: "signal", weak_signal: "signal", no_data: "signal", wifi_lost: "wifi",
  server_unreachable: "offline", server_error: "offline", unknown: "offline",
};

export function OutagesWidget({ selected, fleet }: WidgetProps) {
  const d = fleet.find((x) => x.id === selected);
  const { data: list } = useOutages(selected, 7 * 86400, useTick(fleet, selected, 120_000));
  if (!d) return <Empty icon="offline">Select a vehicle.</Empty>;
  return (
    <div className="wcol">
      {d.silentReason && <div className="notice tone-warn" style={{ margin: 0 }}><Icon name="alert" /><span><b>Silent now:</b> {d.silentReason}</span></div>}
      {!list.length ? <Empty icon="check">No offline periods in the last 7 days.</Empty> : (
        <ul className="timeline">
          {list.map((o, i) => {
            const tone = o.dataKept ? "warn" : "bad";
            return (
              <li key={i} className={`tl-item tone-${tone}`}>
                <span className="tl-icon"><Icon name={CAUSE_ICON[o.cause] ?? "offline"} size={16} /></span>
                <div>
                  <div className="tl-title">{o.text}</div>
                  <div className="tl-detail">
                    {o.dataKept ? "Data kept on the card and sent later — charts are complete" : "Box was not recording — no data for this period"}
                    {o.detail?.attempts ? ` · ${o.detail.attempts} failed uploads` : ""}
                  </div>
                  <div className="tl-time">{dateTime(o.from)} · {duration(o.durS)}{o.place ? ` · near ${o.place}` : ""}</div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
