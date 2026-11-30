// TEMPORARY diagnostics for the database-lifecycle-recovery restore hang (#156 follow-up).
// Loaded with `node --import` into the server that spec spawns; never part of the product.
// Logs inbound requests and their completion, outbound requests, event-loop stalls, and on
// SIGUSR2 the resources keeping the process busy. Remove before merging.
import diagnostics from "node:diagnostics_channel";

const started = Date.now();
const stamp = () => `${new Date().toISOString()} +${Date.now() - started}ms`;
const line = (text) => process.stderr.write(`[diag] ${stamp()} ${text}\n`);
const describeRequest = (request) => `${request.method} ${request.url}`;

diagnostics.subscribe("http.server.request.start", ({ request }) => {
  line(`in  start ${describeRequest(request)}`);
});
diagnostics.subscribe("http.server.response.finish", ({ request, response }) => {
  line(`in  finish ${describeRequest(request)} -> ${response.statusCode}`);
});
diagnostics.subscribe("http.client.request.start", ({ request }) => {
  line(`out start ${request.method} ${request.host ?? ""}${request.path}`);
});
diagnostics.subscribe("undici:request:create", ({ request }) => {
  line(`out fetch ${request.method} ${request.origin}${request.path}`);
});
diagnostics.subscribe("undici:request:headers", ({ request, response }) => {
  line(`out done  ${request.origin}${request.path} -> ${response.statusCode}`);
});
diagnostics.subscribe("undici:request:error", ({ request, error }) => {
  line(`out error ${request.origin}${request.path} -> ${error?.code ?? error?.name ?? "error"}`);
});

let last = Date.now();
setInterval(() => {
  const lag = Date.now() - last - 200;
  if (lag > 250) line(`event loop stalled ${lag}ms`);
  last = Date.now();
}, 200).unref();

process.on("SIGUSR2", () => {
  const counts = {};
  for (const kind of process.getActiveResourcesInfo()) counts[kind] = (counts[kind] ?? 0) + 1;
  line(`active resources ${JSON.stringify(counts)}`);
});
process.on("SIGTERM", () => line("received SIGTERM"));
process.on("exit", (code) => line(`exit ${code}`));
line(`preload ready pid=${process.pid}`);
