const uid = () => "b" + require("node:crypto").randomBytes(16).toString("hex");
const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Colombo" }).format(
    new Date(),
  );
const month = () => today().slice(0, 7);
function next(date) {
  const d = new Date(date.slice(0, 7) + "-01T00:00Z");
  d.setUTCMonth(d.getUTCMonth() + 2, 0);
  d.setUTCDate(Math.min(+date.slice(8), d.getUTCDate()));
  return d.toISOString().slice(0, 10);
}
function check(ok, message) {
  if (!ok) throw Object.assign(new Error(message), { status: 400 });
}
function field(x, k, len = 85, optional = false) {
  let s = x[k] ?? "";
  check(
    typeof s === "string" && s.length <= len && (optional || s.trim()),
    "Check " + k,
  );
  return s.trim();
}
function money(v) {
  check(Number.isSafeInteger(v) && v >= 0 && v <= 1e11, "Invalid amount");
  return v;
}
function member(g, id) {
  check(
    typeof id === "string" &&
      Object.hasOwn(g.joined, id) &&
      !g.inactive.includes(id),
    "Choose an active member",
  );
}
function day(x) {
  let v = x.day ?? 10;
  check(Number.isInteger(v) && v >= 1 && v <= 28, "Choose a day from 1–28");
  return v;
}
// Maximize zero-sum prefixes to minimize the number of transfers.
function optimize(net) {
  let n = { ...net },
    ids = Object.keys(n).filter((id) => n[id]),
    order = ids;
  if (ids.length <= 15) {
    let size = 1 << ids.length,
      score = new Uint8Array(size),
      last = new Uint8Array(size);
    for (let s = 1; s < size; s++) {
      let sum = 0,
        best = -1;
      ids.forEach((id, j) => {
        let bit = 1 << j;
        if (s & bit) {
          sum += n[id];
          let v = score[s ^ bit];
          if (v > best) {
            best = v;
            last[s] = j;
          }
        }
      });
      score[s] = best + (sum === 0);
    }
    order = [];
    for (let s = size - 1; s; s ^= 1 << last[s]) order.push(ids[last[s]]);
  }
  let credit = order.filter((id) => n[id] > 0),
    j = 0,
    out = [];
  for (let from of order)
    while (n[from] < 0) {
      let to = credit[j],
        amount = Math.min(-n[from], n[to]);
      out.push({ from, to, amount });
      n[from] += amount;
      n[to] -= amount;
      if (!n[to]) j++;
    }
  return out;
}
function ledger(g) {
  let net = Object.fromEntries(Object.keys(g.joined).map((id) => [id, 0])),
    fund = 0,
    reserved = 0,
    pairs = new Map();
  function owe(from, to, amount) {
    if (from === to || !amount) return;
    net[from] -= amount;
    net[to] += amount;
    let key = [from, to].sort().join(":"),
      old = pairs.get(key);
    if (old) amount += old.from === from ? old.amount : -old.amount;
    if (!amount) return pairs.delete(key);
    if (amount < 0) [from, to] = [to, from];
    pairs.set(key, { from, to, amount: Math.abs(amount) });
  }
  for (let i of g.items) {
    if (["void", "rejected"].includes(i.status)) continue;
    let ok = i.status === "confirmed",
      a = i.amount,
      p = i.payer;
    switch (i.kind) {
      case "contribution":
        if (ok) fund += a;
        break;
      case "expense":
        if (i.source === "personal")
          for (let [id, v] of Object.entries(i.shares)) owe(id, p, v);
        else if (i.source === "claim" && !ok) reserved += a;
        else fund -= a;
        break;
      case "debt":
        owe(p, i.to, a);
        break;
      case "payment":
        if (!ok) break;
        owe(i.to, p, a);
        if (i.mode !== "simplified") break;
      // Simplified transfers replace the remaining routes.
      case "offset":
        pairs.clear();
        for (let t of optimize(net))
          pairs.set([t.from, t.to].sort().join(":"), t);
    }
  }
  return {
    fund,
    reserved,
    net,
    original: [...pairs.values()],
    simplified: optimize(net),
  };
}
function item(by, title, amount, kind) {
  return {
    by,
    title,
    amount,
    kind,
    id: uid(),
    payer: by,
    date: today(),
    created: new Date().toISOString(),
    status: "recorded",
    shares: {},
    receipt: "",
    note: "",
    category: null,
    source: null,
    to: null,
    month: null,
    mode: null,
    reviewer: null,
  };
}
function add(g, x, u) {
  let l = ledger(g),
    a = money(x.amount),
    i = item(u, field(x, "title"), a, field(x, "kind"));
  i.note = field(x, "note", 400, true);
  check(a || i.kind === "offset", "Amount must be positive");
  switch (i.kind) {
    case "expense":
    case "debt":
      i.date = field(x, "date", 10);
      check(
        /^\d{4}-\d\d-\d\d$/.test(i.date) &&
          Number.isFinite(Date.parse(i.date)) &&
          new Date(i.date).toISOString().startsWith(i.date) &&
          i.date <= today(),
        "Invalid date",
      );
      i.payer = field(x, "payer");
      member(g, i.payer);
      if (i.kind === "debt") {
        i.to = field(x, "to");
        member(g, i.to);
        check(i.to !== i.payer, "Choose different members");
        break;
      }
      i.category = field(x, "category", 36);
      i.source = field(x, "source");
      if (i.source === "personal") {
        let sum = 0;
        for (let [id, v] of Object.entries(x.shares ?? {})) {
          member(g, id);
          i.shares[id] = money(v);
          sum += v;
        }
        check(sum === a, "Shares must equal the total");
      } else {
        check(
          ["fund", "claim"].includes(i.source) && a <= l.fund - l.reserved,
          "Insufficient available fund balance",
        );
        if (i.source === "claim") i.status = "pending";
      }
      break;
    case "contribution":
      i.month = field(x, "month", 7);
      check(
        /^\d{4}-(0[1-9]|1[0-2])$/.test(i.month) &&
          i.month >= g.joined[u] &&
          i.month <= month() &&
          g.fees[
            Object.keys(g.fees)
              .sort()
              .filter((k) => k <= i.month)
              .pop()
          ] === a,
        "Check month and amount",
      );
      check(
        !g.items.some(
          (t) =>
            t.kind === i.kind &&
            t.payer === u &&
            t.month === i.month &&
            t.status !== "rejected",
        ),
        "Already submitted",
      );
      i.status = "pending";
      break;
    case "payment":
    case "offset":
      check(
        !g.items.some((t) => t.kind === "payment" && t.status === "pending"),
        "Review pending transfer first",
      );
      if (i.kind === "offset") {
        check(
          !a &&
            g.admins.includes(u) &&
            !l.simplified.length &&
            l.original.length,
          "Only balanced cycles can be cleared",
        );
        break;
      }
      i.mode = field(x, "mode");
      i.to = field(x, "to");
      member(g, i.to);
      check(
        ["original", "simplified"].includes(i.mode) &&
          l[i.mode].some((t) => t.from === u && t.to === i.to && a <= t.amount),
        "Balance changed or amount too high",
      );
      i.status = "pending";
      break;
    default:
      check(false, "Unknown entry type");
  }
  return i;
}
function due(g, now = today()) {
  for (let [key, date] of Object.entries(g.repeats)) {
    let old = g.items.find((i) => i.id === key);
    while (date <= now) {
      g.version++;
      if (old.source === "fund") {
        let l = ledger(g);
        if (old.amount > l.fund - l.reserved) {
          delete g.repeats[key];
          g.events.push(
            date + " · Repeat paused, insufficient funds · " + old.title,
          );
          break;
        }
      }
      let i = item(g.owner, old.title, old.amount, "expense");
      for (let k of ["source", "category", "payer", "shares"]) i[k] = old[k];
      i.date = date;
      i.note = "Monthly repeat of " + key;
      g.items.push(i);
      g.events.push(date + " · Monthly repeat · " + i.title);
      g.repeats[key] = date = next(date);
    }
  }
}
function edit(g, op, x, me) {
  let u = me.id,
    admin = g.admins.includes(u);
  if (["review", "dispute", "repeat"].includes(op)) {
    let i = g.items.find((t) => t.id === x.item);
    check(i, "Entry unavailable");
    if (op === "dispute")
      return g.events.push(
        today() +
          " · " +
          me.name +
          " disputed " +
          i.title +
          " · " +
          field(x, "reason", 160),
      );
    if (op === "repeat") {
      check(
        admin && i.kind === "expense" && i.status === "recorded",
        "Choose a recorded purchase as an admin",
      );
      member(g, i.payer);
      Object.keys(i.shares).forEach((id) => member(g, id));
      if (g.repeats[i.id]) delete g.repeats[i.id];
      else g.repeats[i.id] = next(today());
      return;
    }
    let d = x.decision;
    if (d === "void") {
      check(
        (admin || i.by === u) &&
          ["expense", "debt"].includes(i.kind) &&
          i.status !== "void" &&
          (i.source !== "claim" || i.status === "pending"),
        "Cannot reverse this entry",
      );
      check(
        !g.items
          .slice(g.items.indexOf(i) + 1)
          .some((t) => t.kind === "payment" && t.status !== "rejected"),
        "Later payments exist. Add a correcting entry.",
      );
      delete g.repeats[i.id];
    } else {
      check(
        i.status === "pending" && ["confirmed", "rejected"].includes(d),
        "Already reviewed",
      );
      check(
        (d === "rejected" && i.payer === u) ||
          (i.kind === "payment" ? i.to === u : admin),
        "Unauthorized review",
      );
    }
    i.status = d;
    i.reviewer = u;
    return;
  }
  check(admin, "Admin only");
  if (op === "settings") {
    g.name = field(x, "name", 55);
    g.day = day(x);
    g.fees[next(today()).slice(0, 7)] = money(x.fee);
    return;
  }
  if (op === "rotate") {
    g.invite = uid();
    return;
  }
  let id = x.target;
  member(g, id);
  check(g.owner === u && id !== u, "Owner only");
  let was = g.admins.includes(id);
  g.admins = g.admins.filter((v) => v !== id);
  if (op === "promote") {
    if (!was) g.admins.push(id);
    return;
  }
  check(op === "remove", "Unknown action");
  check(
    !ledger(g).original.some((t) => [t.from, t.to].includes(id)),
    "Settle debts first",
  );
  for (let i of g.items) {
    check(
      i.status !== "pending" || ![i.payer, i.to].includes(id),
      "Review payments first",
    );
    if (i.payer === id || Object.hasOwn(i.shares, id)) delete g.repeats[i.id];
  }
  g.inactive.push(id);
  g.invite = uid();
}
module.exports = {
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
};
