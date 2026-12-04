// Shared Socket.IO access for the IVR module (ring pop-up + break alerts).
// routes/index.js: setIvrSocketGetter(getIO)  (unchanged wiring)
let getIO = null;
export const setIvrSocketGetter = (fn) => {
  getIO = fn;
};

export const emitTo = (rooms, event, data) => {
  try {
    const io = getIO?.();
    if (!io) return;
    for (const r of rooms) io.to(r).emit(event, data);
  } catch (e) {
    console.error("IVR socket emit failed:", e.message);
  }
};
