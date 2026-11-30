import "@testing-library/jest-dom/vitest";

// jsdom 31's Blob has no stream(), which undici's `new Response(blob)` / `response.blob()` need.
// Rebuild it from arrayBuffer() so fetch-mocking tests keep working.
if (typeof Blob !== "undefined" && typeof Blob.prototype.stream !== "function") {
  Blob.prototype.stream = function stream(this: Blob) {
    const source = this;
    return new ReadableStream<Uint8Array<ArrayBuffer>>({
      async pull(controller) {
        controller.enqueue(new Uint8Array(await source.arrayBuffer()));
        controller.close();
      },
    });
  };
}
