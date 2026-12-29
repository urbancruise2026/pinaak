"use client";

import React from "react";
import { PhoneMissed, X } from "lucide-react";
import { getMissedReminder } from "../ivrApi";
import { useIvrAllowed } from "../useIvrAllowed";

// For agents the Shift module assigns to "today_missed" (and only inside their window):
//  - pop-up as soon as a new missed call arrives,
//  - then "You have X missed calls pending" every 10 minutes until X is 0.
// Polls GET /ivr/missed/reminder every 30s. Mount once next to <IvrCallPopup />.
const EVERY_MS = 10 * 60 * 1000;

const MissedReminderPopup: React.FC = () => {
  const [msg, setMsg] = React.useState<{ pending: number; fresh: boolean } | null>(null);
  const { allowed, deny } = useIvrAllowed();
  const lastLatest = React.useRef<string | null | undefined>(undefined);
  const lastShown = React.useRef(0);

  React.useEffect(() => {
    if (!allowed) return;
    let stop = false;
    const load = async () => {
      if (document.hidden) return;
      try {
        const d = await getMissedReminder();
        if (stop) return;
        if (!d.eligible || d.pending <= 0) {
          setMsg(null);
          lastLatest.current = d.latest;
          return;
        }
        const first = lastLatest.current === undefined;
        const isNew = !first && d.latest !== lastLatest.current;
        lastLatest.current = d.latest;
        const due = Date.now() - lastShown.current >= EVERY_MS;
        if (isNew || first || due) {
          lastShown.current = Date.now();
          setMsg({ pending: d.pending, fresh: isNew });
        } else {
          setMsg((m) => (m ? { ...m, pending: d.pending } : m));
        }
      } catch (e) {
        const status = (e as { response?: { status?: number } })?.response?.status;
        if (status === 401 || status === 403 || status === 404) deny();
      }
    };
    load();
    const t = setInterval(load, 30000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [allowed, deny]);

  if (!msg) return null;
  return (
    <div className="fixed bottom-4 right-4 z-[56] w-[320px] max-w-[calc(100vw-2rem)]">
      <div className="rounded-xl border-2 border-red-300 bg-red-50 p-3 text-red-900 shadow-xl">
        <div className="flex items-start gap-2">
          <PhoneMissed className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold">{msg.fresh ? "New missed call" : "Missed calls reminder"}</p>
            <p className="text-xs">
              You have <b>{msg.pending}</b> missed call{msg.pending === 1 ? "" : "s"} pending today. Please call back.
            </p>
          </div>
          <button type="button" aria-label="Close" onClick={() => setMsg(null)} className="rounded p-1 hover:bg-black/10">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default MissedReminderPopup;
