"use client";

import React from "react";
import { AlertTriangle, X } from "lucide-react";
import { getSocket } from "@/lib/socket";
import type { BreakAlert } from "../ivr.types";

// Admin pop-up: 3 or more agents on break at the same time during working hours.
// Server event "ivr:break-alert" goes only to the admin staff ids
// (MANAGE_STAFF_IDS + IVR_ALERT_STAFF_IDS). Mount once next to <IvrCallPopup />.
const BreakAlertPopup: React.FC = () => {
  const [alert, setAlert] = React.useState<BreakAlert | null>(null);

  React.useEffect(() => {
    const onAlert = (a: BreakAlert) => setAlert(a);
    type Sock = ReturnType<typeof getSocket>;
    let bound: Sock | null = null;
    const bind = () => {
      let cur: Sock | null = null;
      try {
        cur = getSocket();
      } catch {
        cur = null;
      }
      if (cur === bound) return;
      bound?.off("ivr:break-alert", onAlert);
      bound = cur;
      bound?.on("ivr:break-alert", onAlert);
    };
    bind();
    const t = setInterval(bind, 2000);
    return () => {
      clearInterval(t);
      bound?.off("ivr:break-alert", onAlert);
    };
  }, []);

  if (!alert) return null;
  const red = alert.level === "red";
  const tone = red ? "border-red-400 bg-red-50 text-red-900" : "border-orange-400 bg-orange-50 text-orange-900";
  const dot = { green: "bg-green-500", orange: "bg-orange-500", red: "bg-red-500" } as const;

  return (
    <div className="fixed right-4 top-4 z-[60] w-[340px] max-w-[calc(100vw-2rem)]">
      <div className={`rounded-2xl border-2 p-4 shadow-2xl ${tone}`}>
        <div className="flex items-start gap-2">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-extrabold">{red ? "Too many agents on break" : "Warning: agents on break"}</p>
            <p className="text-xs">
              {alert.message} Working hours - calls may be missed.
            </p>
          </div>
          <button type="button" aria-label="Close" onClick={() => setAlert(null)} className="rounded p-1 hover:bg-black/10">
            <X className="h-4 w-4" />
          </button>
        </div>
        <ul className="mt-2 space-y-1">
          {alert.agents.map((a) => (
            <li key={a.agentName} className="flex items-start gap-2 text-xs">
              <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${dot[a.status]}`} />
              <span>{a.message}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};

export default BreakAlertPopup;
