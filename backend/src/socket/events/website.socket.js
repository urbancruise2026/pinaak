import { getIO } from "../socket.js";
import { buildAllowedCities } from "../../module/Website/website.service.js";

export default function websiteSocket(socket) {
  socket.on("joinWebsiteRooms", ({ cities = [], isAdmin = false } = {}) => {
    socket.join("website:global");                       // everyone gets Global leads
    if (isAdmin) socket.join("website:admin");           // admin gets every city
    buildAllowedCities(cities.filter((c) => typeof c === "string"))
      .forEach((c) => socket.join(`website:city:${c}`));
  });
}

export const emitWebsiteEnquiry = (type, payload) => {
  try {
    const city = String(payload.city ?? "").trim().toLowerCase();
    const room = !city || city === "global" || city === "india"
      ? "website:global" : `website:city:${city}`;
    getIO().to(room).to("website:admin")
      .emit("websiteEnquiryCreated", { type, created_at: new Date().toISOString(), ...payload });
  } catch (e) {
    console.error("emitWebsiteEnquiry failed:", e.message);   // never fail the request
  }
};