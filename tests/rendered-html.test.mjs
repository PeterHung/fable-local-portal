import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request("http://localhost/", {
      headers: { accept: "text/html" },
    }),
    {
      ASSETS: {
        fetch: async () => new Response("Not found", { status: 404 }),
      },
    },
    {
      waitUntil() {},
      passThroughOnException() {},
    },
  );
}

test("server-renders the Fable Local portal", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<title>Fable Local｜本機 AI 控制台<\/title>/i);
  assert.match(html, /Fable Local/);
  assert.match(html, /Fable Fusion/);
  assert.match(html, /Q4_K_M/);
  assert.doesNotMatch(html, /codex-preview|react-loading-skeleton/i);
});

test("keeps inference local and launchers portable", async () => {
  const [sharedApi, page, startScript, stopScript] = await Promise.all([
    readFile(new URL("../app/api/ollama/_shared.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../outputs/啟動-Fable-入口.command", import.meta.url), "utf8"),
    readFile(new URL("../outputs/停止-Fable-入口.command", import.meta.url), "utf8"),
  ]);

  assert.match(sharedApi, /http:\/\/127\.0\.0\.1:11434/);
  assert.match(sharedApi, /fable-fusion-27b:Q4_K_M/);
  assert.match(page, /fable-fusion-27b:Q4_K_M/);
  assert.match(startScript, /SCRIPT_DIR="\$\{0:A:h\}"/);
  assert.match(stopScript, /SCRIPT_DIR="\$\{0:A:h\}"/);
  assert.doesNotMatch(`${startScript}\n${stopScript}`, /\/Users\//);
});
