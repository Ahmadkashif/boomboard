import type { Metadata } from "next";
import { branchOf, nowIn } from "@/product/board";
import { history } from "@/server/audit";
import { pageWorkspace } from "@/server/page";

export const metadata: Metadata = { title: "History" };

const words: Record<string, string> = { "job.cancelled": "Job canceled", "invitation.cancelled": "Invitation canceled", "start.stopped": "Start refused, outside the limits", "reading.outside": "Reading outside the limits", "reading.added": "Reading added", "member.role": "Role changed", "tank.flushed": "Tank drained, not cleaned out", "alert.sent": "Forecast alert sent", "link.made": "Cab link made", "link.renewed": "Cab link replaced", "link.stopped": "Cab link stopped" };
const say = (a: string) => words[a] ?? a.charAt(0).toUpperCase() + a.slice(1).replace(".", " ");

export default async function Page() {
  const ws = await pageWorkspace(), b = branchOf(ws.id), shift = b ? nowIn(b) - Date.now() : 0;
  const when = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: b?.time_zone ?? "UTC" });
  return (
    <>
      <h1>History</h1>
      <p>Who changed what: the last 200 changes. The full record is in the export under Workspace.</p>
      <div className="panel scroll"><table className="log">
        <thead><tr><th scope="col">When{!b && ", UTC"}</th><th scope="col">Who</th><th scope="col">What</th></tr></thead>
        <tbody>{history(ws.id, { count: 200 }).map((h) => <tr key={h.id}><td><time dateTime={h.at}>{when.format(Date.parse(h.at) + shift)}</time></td><td>{h.user_name}</td><td>{say(h.action)}{h.subject && `: ${h.subject}`}</td></tr>)}</tbody>
      </table></div>
    </>
  );
}
