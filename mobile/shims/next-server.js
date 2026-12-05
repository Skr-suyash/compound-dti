// `next/server` for the in-process API router.
const { LocalResponse } = require("./local-response");

function after(task) {
  Promise.resolve()
    .then(() => (typeof task === "function" ? task() : task))
    .catch((error) => console.warn("Background task failed:", error?.message ?? error));
}

module.exports = { NextResponse: LocalResponse, after };
