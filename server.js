const dns = require("node:dns");
dns.setServers(["8.8.8.8", "1.1.1.1"]);
const { MongoClient } = require("mongodb");
const { createServer } = require("node:http");
const { readFileSync } = require("node:fs");
const {
  scrypt,
  randomBytes,
  timingSafeEqual,
  createHash,
} = require("node:crypto");
const derive = require("node:util").promisify(scrypt);
const {
  check,
  field,
  money,
  member,
  day,
  uid,
  today,
  month,
  ledger,
  item,
  add,
  due,
  edit,
} = require("./ledger");
const uri = process.env.MONGODB_URI;
if (!uri) throw Error("Set MONGODB_URI in .env or your host environment");
const client = new MongoClient(uri, {
  serverSelectionTimeoutMS: 10000,
  maxPoolSize: 12,
});
const db = client.db(process.env.MONGODB_DB || "boardmate");
const users = db.collection("users"),
  houses = db.collection("houses"),
  sessions = db.collection("sessions"),
  pictures = db.collection("pictures");
const hash = (s) => createHash("sha256").update(s).digest("hex");
const fresh = (name) => ({
  name,
  id: uid(),
  phone: "",
  bank: "",
  account: "",
  holder: "",
  branch: "",
  qr: "",
  avatar: "",
});
const ttl = 28800;
function cookie(res, value) {
  res.setHeader(
    "Set-Cookie",
    "bm=" +
      value +
      "; Path=/; HttpOnly; SameSite=Strict; Max-Age=" +
      (value ? ttl : 0) +
      (process.env.NODE_ENV === "production" ? "; Secure" : ""),
  );
}
async function auth(op, x, sid, res) {
  if (op === "logout") {
    await sessions.deleteOne({ _id: sid });
    cookie(res, "");
    return {};
  }
  const email = field(x, "email", 180).toLowerCase(),
    pw = x.password;
  check(
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) &&
      typeof pw === "string" &&
      pw.length >= 8 &&
      pw.length <= 128,
    "Enter a valid email and password (8–128 characters)",
  );
  const record = op === "login" ? await users.findOne({ email }) : null;
  const salt = record?.salt || uid(),
    key = await derive(pw, salt, 64);
  let user;
  if (op === "register") {
    const profile = fresh(field(x, "name", 45));
    user = profile.id;
    await users.insertOne({
      _id: user,
      email,
      salt,
      key: key.toString("hex"),
      profile,
    });
  } else {
    check(
      record && timingSafeEqual(key, Buffer.from(record.key, "hex")),
      "Incorrect email or password",
    );
    user = record._id;
  }
  const token = randomBytes(32).toString("hex");
  await sessions.insertOne({
    _id: hash(token),
    user,
    expires: new Date(Date.now() + ttl * 1000),
  });
  await sessions.deleteOne({ _id: sid });
  cookie(res, token);
  return {};
}
async function picture(input = "", current = "", opts) {
  if (input === "" || input === current) return input;
  const prefix = "data:image/jpeg;base64,";
  check(
    typeof input === "string" &&
      input.length < 1500000 &&
      input.startsWith(prefix),
    "Choose a smaller JPEG",
  );
  let b = Buffer.from(input.slice(prefix.length), "base64");
  check(
    b.length >= 4 &&
      b[0] === 255 &&
      b[1] === 216 &&
      b.at(-2) === 255 &&
      b.at(-1) === 217 &&
      b.toString("base64") === input.slice(prefix.length),
    "Invalid JPEG",
  );
  const key = uid();
  await pictures.insertOne({ _id: key, url: input, created: new Date() }, opts);
  return key;
}
async function sample(g, opts) {
  const docs = [
    "Amaya",
    "Kavindu",
    "Ravi",
    "Nethmi",
    "Dilan",
    "Ishara",
    "Kasun",
    "Minoli",
  ].map((name) => {
    const profile = fresh(name);
    g.joined[profile.id] = month();
    return { _id: profile.id, profile };
  });
  await users.insertMany(docs, opts);
  const ids = Object.keys(g.joined);
  for (let p of ids.slice(0, 7))
    g.items.push({
      ...item(p, "Monthly contribution", 100000, "contribution"),
      month: month(),
      status: "confirmed",
    });
  for (let [title, cost, category, j, source] of [
    ["Kitchen supplies", 850, "Household", 1, "fund"],
    ["Vegetables & rice", 1890, "Groceries", 2, "personal"],
    ["Water refill", 400, "Water", 3, "fund"],
    ["Evening snacks", 720, "Snacks", 4, "personal"],
    ["Dinner at home", 3150, "Food", 0, "personal"],
  ]) {
    let i = { ...item(ids[j], title, cost * 100, "expense"), source, category };
    if (source === "personal")
      i.shares = Object.fromEntries(ids.map((id) => [id, i.amount / 9]));
    g.items.push(i);
  }
}
function houseDoc(g) {
  return {
    _id: g.id,
    active: Object.keys(g.joined).filter((id) => !g.inactive.includes(id)),
    invite: g.invite,
    g,
  };
}
async function save(g, opts) {
  await houses.replaceOne({ _id: g.id }, houseDoc(g), opts);
}
async function handle(op, x, u, opts) {
  let { profile: me } = await users.findOne({ _id: u }, opts);
  if (op === "picture" && [me.avatar, me.qr].filter(Boolean).includes(x.key)) {
    const image = await pictures.findOne({ _id: x.key }, opts);
    check(image, "Image unavailable");
    return { url: image.url };
  }
  if (op === "profile") {
    for (let [k, len] of Object.entries({
      name: 45,
      holder: 80,
      bank: 60,
      branch: 60,
      account: 40,
      phone: 40,
    }))
      me[k] = field(x, k, len, k === "phone");
    for (let k of ["avatar", "qr"]) me[k] = await picture(x[k], me[k], opts);
    check(me.qr, "Upload your payment QR");
    await users.updateOne({ _id: u }, { $set: { profile: me } }, opts);
    return {};
  }
  if (["create", "demo"].includes(op)) {
    const demo = op === "demo",
      fee = demo ? 100000 : money(x.fee);
    check(demo || me.qr, "Complete your bank profile first");
    const g = {
      id: uid(),
      name: demo ? "Lake House" : field(x, "name", 55),
      demo,
      owner: u,
      admins: [u],
      inactive: [],
      invite: uid(),
      day: day(x),
      start: month(),
      joined: { [u]: month() },
      fee,
      fees: { [month()]: fee },
      version: 0,
      events: [],
      items: [],
      repeats: {},
    };
    if (demo) await sample(g, opts);
    await houses.insertOne(houseDoc(g), opts);
    return { id: g.id };
  }
  if (op === "state") {
    const rows = await houses
      .find({ active: u }, { ...opts, projection: { "g.name": 1 } })
      .sort({ _id: 1 })
      .toArray();
    const groups = rows.map((r) => ({ id: r._id, name: r.g.name })),
      out = { me, groups, today: today() };
    if (!groups.length) return out;
    const id = groups.find((v) => v.id === x.id)?.id || groups[0].id;
    let { g } = await houses.findOne({ _id: id }, opts),
      version = g.version;
    due(g);
    if (g.version !== version) await save(g, opts);
    if (!g.admins.includes(u)) g.invite = null;
    let members = {};
    for (let { profile: p } of await users
      .find(
        { _id: { $in: Object.keys(g.joined) } },
        { ...opts, projection: { profile: 1 } },
      )
      .toArray())
      members[p.id] = g.inactive.includes(p.id)
        ? { id: p.id, name: p.name }
        : p;
    return { ...out, group: g, ledger: ledger(g), members };
  }
  let join = op === "join";
  const doc = await houses.findOne(
    join ? { invite: field(x, "code") } : { _id: field(x, "id"), active: u },
    opts,
  );
  check(doc, "Group or invite unavailable");
  const { g } = doc;
  if (join) {
    check(
      !g.demo && me.qr && !Object.hasOwn(g.joined, u),
      "Check your bank profile, membership and invite",
    );
    g.joined[u] = month();
  } else {
    member(g, u);
    if (op === "picture") {
      let key = field(x, "key", 40);
      check(
        g.items.some((i) => i.receipt === key) ||
          (await users.findOne(
            {
              _id: { $in: doc.active },
              $or: [{ "profile.qr": key }, { "profile.avatar": key }],
            },
            opts,
          )),
        "Image unavailable",
      );
      return { url: (await pictures.findOne({ _id: key }, opts)).url };
    }
    check(g.version === x.version, "Group changed. Refresh and try again.");
    if (op === "add") {
      const i = add(g, x, u);
      i.receipt = await picture(x.receipt, "", opts);
      g.items.push(i);
    } else edit(g, op, x, me);
  }
  g.version++;
  g.events.push(
    [
      today(),
      me.name,
      [
        op,
        field(x, "decision", 20, true),
        field(x, "title", 85, true),
        field(x, "item", 40, true),
      ]
        .filter(Boolean)
        .join(" "),
    ].join(" · "),
  );
  await save(g, opts);
  return { id: g.id };
}
const files = new Map();
for (let [name, type] of Object.entries({
  "index.html": "text/html; charset=utf-8",
  "main.js": "text/javascript",
  "main.css": "text/css",
  "house.svg": "image/svg+xml",
  "icon.svg": "image/svg+xml",
  "app.webmanifest": "application/manifest+json",
  "sw.js": "text/javascript",
  "font.woff2": "font/woff2",
}))
  files.set("/" + name, [type, readFileSync(__dirname + "/public/" + name)]);
let attempts = 0;
setInterval(() => (attempts = 0), 60000).unref();
const server = createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
  );
  res.setHeader("Content-Type", "application/json");
  try {
    const url = new URL(req.url, "http://localhost"),
      path = url.pathname;
    if (path === "/health") {
      await db.command({ ping: 1 });
      return res.end('{"ok":true}');
    }
    if (
      req.method === "GET" &&
      files.has(path === "/" ? "/index.html" : path)
    ) {
      let [type, data] = files.get(path === "/" ? "/index.html" : path);
      res.setHeader("Content-Type", type);
      return res.end(data);
    }
    check(
      path === "/api" &&
        req.method === "POST" &&
        req.headers["content-type"]?.split(";")[0] === "application/json",
      "Expected JSON POST",
    );
    let parts = [],
      size = 0;
    for await (let chunk of req) {
      size += chunk.length;
      check(size < 3500000, "Request too large");
      parts.push(chunk);
    }
    let x;
    try {
      x = JSON.parse(Buffer.concat(parts).toString());
    } catch {
      check(false, "Invalid JSON");
    }
    check(x && typeof x === "object" && !Array.isArray(x), "Invalid request");
    const op = url.searchParams.get("op"),
      sid = hash(
        req.headers.cookie?.match(/(?:^|; *)bm=([a-f0-9]{64})(?:;|$)/)?.[1] ||
          "",
      );
    let result;
    if (["register", "login", "logout"].includes(op)) {
      if (op !== "logout")
        check(++attempts <= 60, "Too many attempts. Try again in a minute.");
      result = await auth(op, x, sid, res);
    } else {
      const s = await sessions.findOne({
        _id: sid,
        expires: { $gt: new Date() },
      });
      if (!s) {
        res.statusCode = 401;
        return res.end('{"error":"Sign in to continue"}');
      }
      result = await client.withSession((session) =>
        session.withTransaction(() => handle(op, x, s.user, { session }), {
          readConcern: { level: "snapshot" },
          writeConcern: { w: "majority" },
        }),
      );
    }
    res.end(JSON.stringify(result));
  } catch (e) {
    res.statusCode = e.status === 400 || e.code === 11000 ? 400 : 500;
    if (res.statusCode === 500) console.error(e.name, e.code);
    res.end(
      JSON.stringify({
        error:
          e.status === 400
            ? e.message
            : e.code === 11000
              ? "Already registered"
              : "Server error. Please retry.",
      }),
    );
  }
});
async function start() {
  await client.connect();
  await users.createIndex({ email: 1 }, { unique: true, sparse: true });
  await houses.createIndex({ active: 1 });
  await houses.createIndex({ invite: 1 }, { unique: true });
  await sessions.createIndex({ expires: 1 }, { expireAfterSeconds: 0 });
  await pictures.createIndex({ created: 1 }, { sparse: true });
  const port = Number(process.env.PORT || 8095);
  server.listen(
    port,
    process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1",
    () => console.log("BoardMate running on port " + port),
  );
  setInterval(async () => {
    try {
      for await (const { _id } of houses.find(
        { "g.repeats": { $ne: {} } },
        { projection: { _id: 1 } },
      )) {
        await client.withSession((session) =>
          session.withTransaction(async () => {
            let { g } = await houses.findOne({ _id }, { session }),
              v = g.version;
            due(g);
            if (v !== g.version) await save(g, { session });
          }),
        );
      }
    } catch (e) {
      console.error("Recurring update failed", e.name);
    }
  }, 300000).unref();
}
start().catch((e) => {
  console.error(
    "Check MongoDB credentials, network access and permissions.",
    e.name,
    e.code,
  );
  process.exit(1);
});
