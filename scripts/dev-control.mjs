// Translate the launcher's private IPC message into Next.js's own shutdown path.
process.on("message", (message) => {
  if (message === "compound:stop") process.emit("SIGINT");
});
