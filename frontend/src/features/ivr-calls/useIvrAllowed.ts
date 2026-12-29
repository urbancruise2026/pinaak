"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getSocket } from "@/lib/socket";

// Polling widgets (live panel, break / missed pop-ups) stop after a 401/403/404, e.g. when
// they mounted on the login page. This hook starts them again by itself:
//  - as soon as the socket connects (= the person has just logged in), and
//  - every 60 s otherwise (access can be granted later).
// So no page reload is needed after login.
export const useIvrAllowed = () => {
  const [allowed, setAllowed] = useState(true);
  const deniedAt = useRef(0);
  const wasConnected = useRef(false);

  const deny = useCallback(() => {
    deniedAt.current = Date.now();
    wasConnected.current = Boolean(getSocket()?.connected);
    setAllowed(false);
  }, []);

  useEffect(() => {
    if (allowed) return;
    const t = setInterval(() => {
      const connected = Boolean(getSocket()?.connected);
      const justLoggedIn = connected && !wasConnected.current;
      wasConnected.current = connected;
      if (justLoggedIn || Date.now() - deniedAt.current >= 60000) setAllowed(true);
    }, 2000);
    return () => clearInterval(t);
  }, [allowed]);

  return { allowed, deny };
};
