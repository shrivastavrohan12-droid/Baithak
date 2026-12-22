import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createServer } from "node:http";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { MongoMemoryServer } from "mongodb-memory-server";
import { io } from "socket.io-client";
import mongoose from "mongoose";

let mongo;
let serverProcess;
let baseUrl;

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

const getAvailablePort = async () => {
  const probe = createServer();
  probe.listen(0, "127.0.0.1");
  await once(probe, "listening");
  const { port } = probe.address();
  await new Promise((resolve, reject) => probe.close((error) => (error ? reject(error) : resolve())));
  return port;
};

const waitForHealth = async () => {
  let lastError;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      const response = await fetch(`${baseUrl}/health`);
      if (response.ok) return;
    } catch (error) {
      lastError = error;
    }
    await wait(100);
  }
  throw lastError || new Error("Test server did not become healthy");
};

const request = async (path, options = {}) => {
  const response = await fetch(`${baseUrl}${path}`, options);
  return { response, body: await response.json() };
};

const onceWithTimeout = (emitter, event, timeout = 5000) =>
  Promise.race([
    once(emitter, event),
    new Promise((_, reject) => setTimeout(() => reject(new Error(`Timed out waiting for ${event}`)), timeout)),
  ]);

const connectClient = async () => {
  const client = io(baseUrl, { transports: ["websocket"] });
  await onceWithTimeout(client, "connect");
  return client;
};

before(async () => {
  mongo = await MongoMemoryServer.create();
  const port = await getAvailablePort();
  baseUrl = `http://127.0.0.1:${port}`;
  serverProcess = spawn(process.execPath, ["src/app.js"], {
    cwd: process.cwd(),
    env: { ...process.env, MONGO_URI: mongo.getUri(), PORT: String(port), NODE_ENV: "test", FRONTEND_URL: "https://allowed.example.test", CORS_ORIGIN: "" },
    stdio: "pipe",
  });
  await waitForHealth();
});

after(async () => {
  if (serverProcess && !serverProcess.killed) {
    serverProcess.kill("SIGTERM");
    await once(serverProcess, "exit");
  }
  if (mongo) await mongo.stop();
});

test("registers, logs in, saves, and reads meeting history", async () => {
  const username = `user${Date.now()}`;
  const password = "password123";
  const register = await request("/api/v1/users/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Test User", username, password }),
  });
  assert.equal(register.response.status, 201);
  assert.equal(register.body.message, "User Registered");

  const login = await request("/api/v1/users/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  assert.equal(login.response.status, 200);
  assert.equal(typeof login.body.token, "string");

  const saved = await request("/api/v1/users/add_to_activity", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${login.body.token}` },
    body: JSON.stringify({ meeting_code: "test-room" }),
  });
  assert.equal(saved.response.status, 201);

  const history = await request("/api/v1/users/get_all_activity", { headers: { Authorization: `Bearer ${login.body.token}` } });
  assert.equal(history.response.status, 200);
  assert.equal(history.body.length, 1);
  assert.equal(history.body[0].meetingCode, "test-room");
  assert.equal(history.body[0].user_id, username);
});

test("allows configured origins, blocks others, and answers registration preflight", async () => {
  const allowedOrigin = "https://allowed.example.test";
  const allowed = await request("/health", { headers: { Origin: allowedOrigin } });
  assert.equal(allowed.response.headers.get("access-control-allow-origin"), allowedOrigin);

  const blocked = await request("/health", { headers: { Origin: "https://blocked.example.test" } });
  assert.equal(blocked.response.headers.get("access-control-allow-origin"), null);

  const preflight = await fetch(`${baseUrl}/api/v1/users/register`, {
    method: "OPTIONS",
    headers: {
      Origin: allowedOrigin,
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "authorization, content-type",
    },
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("access-control-allow-origin"), allowedOrigin);
  assert.match(preflight.headers.get("access-control-allow-headers"), /authorization/i);
  assert.match(preflight.headers.get("access-control-allow-headers"), /content-type/i);
});

test("rejects non-string tokens and never returns legacy guest history", async () => {
  const guestConnection = await mongoose.createConnection(mongo.getUri()).asPromise();
  try {
    await guestConnection.collection("meetings").insertOne({
      user_id: "guest",
      meetingCode: "legacy-guest-room",
      date: new Date(),
    });
  } finally {
    await guestConnection.close();
  }

  const reservedGuest = await request("/api/v1/users/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Guest", username: "guest", password: "password123" }),
  });
  assert.equal(reservedGuest.response.status, 400);

  const invalidSave = await request("/api/v1/users/add_to_activity", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: { $ne: "" }, meeting_code: "should-not-save" }),
  });
  assert.equal(invalidSave.response.status, 401);

  const injectedHistory = await request("/api/v1/users/get_all_activity?token[$ne]=x");
  assert.equal(injectedHistory.response.status, 200);
  assert.deepEqual(injectedHistory.body, []);
});

test("accepts valid sessions and rejects expired, logged-out, and injected tokens", async () => {
  const username = `session${Date.now()}`;
  const password = "password123";
  await request("/api/v1/users/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Session User", username, password }),
  });
  const login = await request("/api/v1/users/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  const authHeaders = { Authorization: `Bearer ${login.body.token}` };
  const currentUser = await request("/api/v1/users/me", { headers: authHeaders });
  assert.equal(currentUser.response.status, 200);
  assert.equal(currentUser.body.username, username);

  const loggedOut = await request("/api/v1/users/logout", { method: "POST", headers: authHeaders });
  assert.equal(loggedOut.response.status, 200);
  assert.equal((await request("/api/v1/users/me", { headers: authHeaders })).response.status, 401);

  const renewedLogin = await request("/api/v1/users/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  const connection = await mongoose.createConnection(mongo.getUri()).asPromise();
  try {
    await connection.collection("users").updateOne(
      { username },
      { $set: { tokenExpiresAt: new Date(Date.now() - 1000) } }
    );
  } finally {
    await connection.close();
  }
  assert.equal(
    (await request("/api/v1/users/me", { headers: { Authorization: `Bearer ${renewedLogin.body.token}` } })).response.status,
    401
  );
  assert.equal(
    (await request("/api/v1/users/me", { headers: { Authorization: "Bearer {\"$ne\":\"\"}" } })).response.status,
    401
  );
});

test("delivers a socket chat message between two clients in the same room", async () => {
  const first = await connectClient();
  const second = await connectClient();
  try {
    first.emit("join-call", "socket-test-room");
    const joined = onceWithTimeout(second, "user-joined");
    second.emit("join-call", "socket-test-room");
    await joined;

    const message = onceWithTimeout(second, "chat-message");
    first.emit("chat-message", "Hello from the first client", "First client");
    const [data, sender, socketId] = await message;
    assert.equal(data, "Hello from the first client");
    assert.equal(sender, "First client");
    assert.equal(socketId, first.id);
  } finally {
    first.disconnect();
    second.disconnect();
  }
});

test("drops cross-room signals and oversized chat messages", async () => {
  const first = await connectClient();
  const second = await connectClient();
  try {
    first.emit("join-call", "first-room");
    second.emit("join-call", "second-room");
    const noSignal = onceWithTimeout(second, "signal", 300).then(() => false).catch(() => true);
    first.emit("signal", second.id, { type: "offer" });
    assert.equal(await noSignal, true);
    const noChat = onceWithTimeout(first, "chat-message", 300).then(() => false).catch(() => true);
    first.emit("chat-message", "x".repeat(1001), "Sender");
    assert.equal(await noChat, true);
  } finally { first.disconnect(); second.disconnect(); }
});
