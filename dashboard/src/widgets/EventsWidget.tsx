/** Recent events of the selected vehicle in plain words, newest first. */
import type { WidgetProps } from "./types";
import { useEvents, useTick } from "./data";
import { dateTime } from "../lib/format";
import { EVENT_ICON, EVENT_TEXT, eventDetail } from "../lib/text";
import { Empty } from "../components/ui";
import { Icon } from "../components/Icon";

export function EventsWidget({ selected, fleet }: WidgetProps) {
  const { data: events } = useEvents(selected, 7 * 86400, useTick(fleet, selected, 120_000));
  if (!selected) return <Empty icon="events">Select a vehicle.</Empty>;
  if (!events.length) return <Empty icon="events">No events in the last 7 days.</Empty>;
  return (
    <ul className="timeline">
      {events.map((e, i) => {
        const look = EVENT_ICON[e.kind] ?? { icon: "events", tone: "muted" };
        return (
          <li key={i} className={`tl-item tone-${look.tone}`}>
            <span className="tl-icon"><Icon name={look.icon} size={16} /></span>
            <div>
              <div className="tl-title">{EVENT_TEXT[e.kind] ?? e.kind}</div>
              {e.data && <div className="tl-detail">{eventDetail(e.kind, e.data)}</div>}
              <div className="tl-time">{dateTime(e.ts)}{e.place ? ` · ${e.place}` : ""}</div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
