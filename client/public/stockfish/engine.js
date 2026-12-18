// Local development instrumentation can rewrite and truncate plain JS responses.
// Keep the engine byte-for-byte intact and queue UCI commands until it loads.
const commands = [];
self.onmessage = event => commands.push(event);

async function boot() {
  const path = "./runtime/stockfish-19-lite-single.js";
  if (typeof DecompressionStream === "undefined") {
    self.onmessage = null;
    importScripts(path);
  } else {
    const response = await fetch(path + ".gz");
    if (!response.ok) throw new Error("Stockfish HTTP " + response.status);
    const bytes = await response.arrayBuffer();
    const source = new Uint8Array(bytes)[0] === 0x1f
      ? await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()
      : bytes;
    const url = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
    self.onmessage = null;
    try {
      importScripts(url);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  for (const event of commands) self.onmessage(event);
  commands.length = 0;
}

boot().catch(error => setTimeout(() => { throw error; }, 0));
