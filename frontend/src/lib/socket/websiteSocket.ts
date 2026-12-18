import { getSocket } from "./index";

export interface WebsiteEnquiryEvent {
  type: "GAC" | "GAQ";
  id: number; name: string; phone: string; country_code?: string;
  city: string; created_at?: string; pickup_address?: string; drop_address?: string;
}

export const listenToWebsiteEnquiries = (
  opts: { cities: string[]; isAdmin: boolean },
  cb: (e: WebsiteEnquiryEvent) => void,
) => {
  const socket = getSocket();
  const join = () => socket.emit("joinWebsiteRooms", opts);

  socket.off("websiteEnquiryCreated");
  socket.on("websiteEnquiryCreated", cb);
  socket.on("connect", join);        // re-join after reconnect
  if (socket.connected) join();

  return () => {
    socket.off("websiteEnquiryCreated", cb);
    socket.off("connect", join);
  };
};