"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const crypto = require("node:crypto");
const http = require("node:http");
const { EventEmitter } = require("node:events");

const { testTempDir } = require("../test-temp.js");
const { LAUNCH_TIMEOUT_MS, connect, createPage, findBrowser, serveDirectory, startBrowser } = require("./browser.js");

// A browser that writes to stderr and never opens its port, kept in this
// process: a Node start on a loaded Windows runner wrote its stderr after
// the timeout (#362, #365), and outlasted it on a retry (E1.30). The start
// numbered `opensPortOn` writes DevToolsActivePort before it returns, as a
// warm start after a cold CI runner's first one did (E4.7). stop() ends it
// with child.kill() on Windows and with process.kill(-pid) elsewhere, so the
// mock sends that kill to it. args() lists the arguments of each start.
function hangingBrowser(t, { opensPortOn } = {}) {
  const children = new Map();
  const starts = [];
  const kill = process.kill;
  t.mock.method(process, "kill", (pid, signal) => (children.has(-pid) ? children.get(-pid).kill(signal) : kill.call(process, pid, signal)));
  return {
    starts: () => children.size,
    args: () => starts,
    spawnProcess: (_executable, args) => {
      starts.push(args);
      const child = new EventEmitter();
      // Above any pid_max, so it names no real process.
      child.pid = 2 ** 30 + children.size;
      child.exitCode = null;
      child.signalCode = null;
      child.stderr = new EventEmitter();
      child.kill = (signal = "SIGTERM") => {
        if (child.signalCode !== null) return false;
        child.signalCode = signal;
        child.emit("exit", null, signal);
        child.stderr.emit("close");
        return true;
      };
      children.set(child.pid, child);
      if (children.size === opensPortOn) {
        const profile = args.find((arg) => arg.startsWith("--user-data-dir=")).slice("--user-data-dir=".length);
        fs.writeFileSync(path.join(profile, "DevToolsActivePort"), "9222\n/devtools/browser/fake\n");
      }
      const announce = `start ${children.size}\n`;
      process.nextTick(() => child.stderr.emit("data", announce));
      return child;
    },
  };
}

// A browser that writes to stderr and exits with code 3, kept in this process:
// a Node start on a loaded Windows runner took longer than the 5 s timeout, so
// the first start ended before it was counted (E1.30, 2026-10-23).
function crashingBrowser() {
  let starts = 0;
  return {
    starts: () => starts,
    spawnProcess: () => {
      starts += 1;
      const child = new EventEmitter();
      child.pid = 2 ** 30 + starts;
      child.exitCode = null;
      child.signalCode = null;
      child.stderr = new EventEmitter();
      child.kill = () => false;
      process.nextTick(() => {
        child.stderr.emit("data", "boom: missing shared library\n");
        child.exitCode = 3;
        child.emit("exit", 3, null);
        child.stderr.emit("close");
      });
      return child;
    },
  };
}

test("findBrowser prefers BENCH_CHROMIUM, then the first installed browser of the platform", () => {
  const present = new Set(["/opt/chrome", path.join("/usr/bin", "google-chrome"), "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"]);
  const exists = (file) => present.has(file);
  assert.equal(findBrowser({ env: { BENCH_CHROMIUM: "/opt/chrome", PATH: "/usr/bin" }, platform: "linux", exists }), "/opt/chrome");
  assert.equal(findBrowser({ env: { BENCH_CHROMIUM: "/missing" }, platform: "linux", exists }), null);
  assert.equal(findBrowser({ env: { PATH: `/bin${path.delimiter}/usr/bin` }, platform: "linux", exists }), path.join("/usr/bin", "google-chrome"));
  assert.equal(findBrowser({ env: {}, platform: "win32", exists }), "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe");
  assert.equal(findBrowser({ env: { PATH: "/nothing" }, platform: "linux", exists }), null);
});

test("serveDirectory serves the workspace and nothing outside it", async () => {
  const root = testTempDir("bench-serve-");
  fs.writeFileSync(path.join(root, "index.html"), "<p>hola</p>");
  const served = await serveDirectory(root);
  try {
    const page = await fetch(served.url);
    assert.equal(page.status, 200);
    assert.match(page.headers.get("content-type"), /text\/html/);
    assert.equal(await page.text(), "<p>hola</p>");
    assert.equal((await fetch(new URL("missing.js", served.url))).status, 404);
    assert.equal((await fetch(new URL("/..%2f..%2fetc%2fpasswd", served.url))).status, 404);
  } finally {
    await served.close();
  }
});

test("startBrowser retries a start that does not open its DevTools port in time", async (t) => {
  const fake = hangingBrowser(t, { opensPortOn: 2 });
  const started = await startBrowser({ executable: "chromium", timeoutMs: 100, spawnProcess: fake.spawnProcess });
  try {
    assert.equal(started.port, "9222");
    assert.equal(started.browserPath, "/devtools/browser/fake");
    assert.equal(fake.starts(), 2);
  } finally {
    await started.stop();
  }
});

test("startBrowser starts the browser without the desktop keyring", async (t) => {
  // Chromium asks the desktop keyring for the key of its cookies before its
  // first request, and a keyring that never answered left every page of the
  // bench unloaded (E1.56). A CI runner has no desktop keyring, so only the
  // arguments show it here: basic on Linux, a mock keychain on macOS.
  const fake = hangingBrowser(t, { opensPortOn: 1 });
  const started = await startBrowser({ executable: "chromium", timeoutMs: 100, spawnProcess: fake.spawnProcess });
  try {
    assert.equal(fake.args().length, 1);
    assert.ok(fake.args()[0].includes("--password-store=basic"), fake.args()[0].join(" "));
    assert.ok(fake.args()[0].includes("--use-mock-keychain"), fake.args()[0].join(" "));
  } finally {
    await started.stop();
  }
});

test("startBrowser reports the exit code and stderr of a browser that exits on both starts", async (t) => {
  const fake = crashingBrowser();
  await assert.rejects(
    startBrowser({ executable: "chromium", timeoutMs: 5000, spawnProcess: fake.spawnProcess }),
    /the browser exited with code 3 before opening its DevTools port; stderr: boom: missing shared library/,
  );
  assert.equal(fake.starts(), 2);
});

test("startBrowser reports the timeout and stderr of a browser that never opens its port", async (t) => {
  const fake = hangingBrowser(t);
  await assert.rejects(
    startBrowser({ executable: "chromium", timeoutMs: 100, spawnProcess: fake.spawnProcess }),
    /the browser did not open its DevTools port within 100 ms; stderr: start 2/,
  );
  assert.equal(fake.starts(), 2);
});

function cleanupClock(t) {
  const pending = new Map();
  t.mock.method(globalThis, "setTimeout", (fire, ms) => {
    const timer = { fire };
    pending.set(timer, ms);
    return timer;
  });
  t.mock.method(globalThis, "clearTimeout", (timer) => pending.delete(timer));
  return {
    delays: () => [...pending.values()],
    async expire(ms) {
      await new Promise((resolve) => setImmediate(resolve));
      assert.deepEqual(this.delays(), [ms]);
      const [timer] = pending.keys();
      pending.delete(timer);
      timer.fire();
    },
  };
}

test("failed starts release the exit and stderr timers before returning", async (t) => {
  const fake = hangingBrowser(t);
  const clock = cleanupClock(t);
  await assert.rejects(startBrowser({ timeoutMs: 0, spawnProcess: fake.spawnProcess }), /within 0 ms/);
  assert.equal(fake.starts(), 2);
  assert.deepEqual(clock.delays(), []);
});

test("timers bound each failed start when exit and stderr close never arrive", async (t) => {
  const fake = hangingBrowser(t);
  const clock = cleanupClock(t);
  const failure = assert.rejects(startBrowser({
    timeoutMs: 0,
    spawnProcess(...args) {
      const child = fake.spawnProcess(...args);
      child.kill = () => false;
      return child;
    },
  }), /within 0 ms; stderr: start 2/);
  for (const ms of [5000, 1000, 5000, 1000]) await clock.expire(ms);
  await failure;
  assert.deepEqual(clock.delays(), []);
});

function fakeLaunch(t, response) {
  const fake = hangingBrowser(t, { opensPortOn: 1 });
  t.mock.method(require("node:child_process"), "spawn", fake.spawnProcess);
  t.mock.method(http, "createServer", () => Object.assign(new EventEmitter(), {
    listen: (_port, _host, ready) => ready(),
    address: () => ({ port: 9222 }),
    close: (done) => done(),
  }));
  t.mock.method(globalThis, "WebSocket", function () {
    const socket = new EventEmitter();
    socket.addEventListener = socket.on;
    socket.send = (json) => {
      const { id } = JSON.parse(json);
      if (response === "pending") return;
      const reply = response === "error" ? { id, error: { message: "gone" } } : { id, result: {} };
      queueMicrotask(() => socket.emit("message", { data: JSON.stringify(reply) }));
    };
    socket.close = () => socket.emit("close");
    queueMicrotask(() => socket.emit("open"));
    return socket;
  });
  // Capture the fake spawn only in this copy of the module.
  const file = require.resolve("./browser.js");
  const original = require.cache[file];
  delete require.cache[file];
  try {
    return require(file).launchBrowser({ executable: "chromium" });
  } finally {
    require.cache[file] = original;
  }
}

for (const response of ["success", "error", "pending"]) {
  test(`Browser.close releases its timer on ${response} response`, async (t) => {
    const browser = await fakeLaunch(t, response);
    const clock = cleanupClock(t);
    const closing = browser.close();
    assert.deepEqual(clock.delays(), [2000]);
    if (response === "pending") await clock.expire(2000);
    await closing;
    assert.deepEqual(clock.delays(), []);
  });
}

// A DevTools endpoint that accepts the WebSocket handshake and drops the
// connection on the first request, as a browser that dies mid-check does.
async function closingDevTools(t) {
  const server = http.createServer();
  server.on("upgrade", (request, socket) => {
    const accept = crypto.createHash("sha1").update(`${request.headers["sec-websocket-key"]}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest("base64");
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    socket.once("data", () => socket.destroy());
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  return `ws://127.0.0.1:${server.address().port}/devtools/browser/fake`;
}

function stillPending(t, ms) {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms, "still pending");
    t.after(() => clearTimeout(timer));
  });
}

test("a request the browser never answers fails when its DevTools connection closes", async (t) => {
  const connection = await connect(await closingDevTools(t));
  const outcome = await Promise.race([
    connection.send("Browser.getVersion").then(() => "answered", (error) => error.message),
    stillPending(t, 3000),
  ]);
  assert.match(outcome, /Browser\.getVersion: the browser closed its DevTools connection/);
});

function navigation(t, send) {
  const timers = new Set();
  t.mock.method(globalThis, "setTimeout", (callback) => {
    timers.add(callback);
    return callback;
  });
  t.mock.method(globalThis, "clearTimeout", (timer) => timers.delete(timer));
  const events = new EventEmitter();
  const page = createPage({
    on(listener) {
      events.on("message", listener);
      return () => events.off("message", listener);
    },
    send,
  }, "session", "http://127.0.0.1:9/");
  const permanent = events.listeners("message");
  return {
    page,
    load: (sessionId) => events.emit("message", { sessionId, method: "Page.loadEventFired" }),
    expire() {
      assert.equal(timers.size, 1);
      const [timer] = timers;
      timers.delete(timer);
      timer();
    },
    clean() {
      assert.deepEqual(events.listeners("message"), permanent);
      assert.equal(timers.size, 0);
    },
  };
}

test("navigation rejects an invalid URL before starting a load", async (t) => {
  const nav = navigation(t, () => assert.fail("unexpected send"));
  await assert.rejects(nav.page.open("http://["), { code: "ERR_INVALID_URL" });
  nav.clean();
});

for (const [action, command] of [["open", "Page.navigate"], ["reload", "Page.reload"]]) {
  for (const failure of ["throw", "reject"]) {
    test(`navigation cleans up after ${command} ${failure}`, async (t) => {
      const error = new Error("send failed");
      const nav = navigation(t, (method) => {
        assert.equal(method, command);
        if (failure === "throw") throw error;
        return Promise.reject(error);
      });
      await assert.rejects(nav.page[action](), (cause) => cause === error);
      nav.clean();
    });
  }

  test(`navigation catches an early load during ${command} and waits for the reply`, async (t) => {
    const reply = Promise.withResolvers();
    const nav = navigation(t, () => {
      nav.load("session");
      return reply.promise;
    });
    const result = nav.page[action]();
    reply.resolve({});
    await result;
    nav.clean();
  });

  for (const session of [undefined, "session", "other"]) {
    test(`navigation times out for ${command} with load from ${session ?? "nobody"}`, async (t) => {
      const nav = navigation(t, () => session === "other" ? Promise.resolve({}) : new Promise(() => {}));
      const result = nav.page[action]();
      if (session) nav.load(session);
      // Let an answered command settle before firing the deadline.
      await new Promise(setImmediate);
      nav.expire();
      await assert.rejects(result, /the page did not finish loading/);
      nav.clean();
    });
  }
}

test("a start waits up to 60 s before its retry, because a loaded CI runner outlasts 20 s twice", () => {
  // PR #328, Windows: under the rest of the suite, the first four starts of
  // todo-spa ran out of 20 s on both tries, and the next ones took seconds.
  assert.ok(LAUNCH_TIMEOUT_MS >= 60000, `LAUNCH_TIMEOUT_MS is ${LAUNCH_TIMEOUT_MS}`);
});
