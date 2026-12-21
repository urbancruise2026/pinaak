import jwt from "jsonwebtoken";
import { getIO } from "../socket.js";
import { findUserById } from "../../module/user/user.model.js";
import { buildAllowedCities } from "../../module/Website/website.service.js";
import {
  canReceiveWebsiteAlerts,
  isAdminUser,
} from "../../utils/websiteAccess.js";

const readCookie = (header = "", name) => {
  const part = header
    .split(";")
    .map((s) => s.trim())
    .find((s) => s.startsWith(`${name}=`));
  return part ? decodeURIComponent(part.slice(name.length + 1)) : null;
};

export default function websiteSocket(socket) {
  // client payload is ignored on purpose
  socket.on("joinWebsiteRooms", async () => {
    try {
      const token =
        socket.handshake.auth?.token ||
        readCookie(socket.handshake.headers?.cookie, "accessToken");

      if (!token) return;

      const decoded = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET);
      if (decoded.loginType !== "employee") return;

      const user = await findUserById(decoded.id);
      if (!user || !canReceiveWebsiteAlerts(user)) return;

      socket.join("website:global"); // everyone eligible gets global

      if (isAdminUser(user)) {
        socket.join("website:admin"); // admin: every city
        return;
      }

      // Delhi presales -> global + delhi, Mumbai presales -> global + mumbai
      buildAllowedCities(user.city_names || []).forEach((c) =>
        socket.join(`website:city:${c}`),
      );
    } catch (e) {
      console.error("joinWebsiteRooms failed:", e.message);
    }
  });
}

export const emitWebsiteEnquiry = (type, payload) => {
  try {
    const city = String(payload.city ?? "")
      .trim()
      .toLowerCase();

    const room =
      !city || city === "global" || city === "india"
        ? "website:global"
        : `website:city:${city}`;

    getIO()
      .to(room)
      .to("website:admin")
      .emit("websiteEnquiryCreated", {
        type,
        created_at: new Date().toISOString(),
        ...payload,
      });
  } catch (e) {
    console.error("emitWebsiteEnquiry failed:", e.message); // never fail the request
  }
};