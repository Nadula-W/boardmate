import React, { useState as state, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  House,
  Wallet,
  Plus,
  ReceiptText,
  ArrowLeftRight,
  Users,
  Settings,
  LogOut,
  Bell,
  ArrowUpRight,
  ArrowDownLeft,
  ChevronRight,
  X,
  Coffee,
  ShoppingBasket,
  Droplets,
  CookingPot,
  Lightbulb,
  Bus,
  Ellipsis,
  ChartColumn,
  ArrowRight,
  Download,
  RefreshCw,
  Copy,
  Check,
  CircleUserRound,
  Banknote,
  Clock3,
} from "lucide-react";
import "./main.css";
import { bankBranches } from "./bank-directory";
type Bag = Record<string, any>;
type Transfer = { from: string; to: string; amount: number };
const OTHER_OPTION = "__other";
const money = (c: number) =>
  "Rs. " +
  (c / 100).toLocaleString("en-US", {
    minimumFractionDigits: c % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  });
const cents = (x: any) => Math.round((Number(x) || 0) * 100);
const monthName = (m: string) =>
  new Date(m + "-01T12:00").toLocaleString("en-US", {
    month: "long",
    year: "numeric",
  });
const cats: Bag = {
  Food: CookingPot,
  Snacks: Coffee,
  Groceries: ShoppingBasket,
  Water: Droplets,
  Utilities: Lightbulb,
  Household: House,
  Transport: Bus,
  Other: Ellipsis,
};
const nav: Bag = {
  Home: House,
  Expenses: ReceiptText,
  "Settle up": ArrowLeftRight,
  Fund: Wallet,
  Members: Users,
  Reports: ChartColumn,
  Settings: Settings,
};
const sources: Bag = {
  personal: "Personal money",
  fund: "Common fund",
  claim: "Reimburse from fund",
};
const invite = new URLSearchParams(location.search).get("join") || "";
const blank = { me: null, groups: [], members: {}, today: "", group: null };
async function api(op: string, b: Bag = {}) {
  const res = await fetch("/api?op=" + op, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(b),
  });
  const v = await res.json();
  if (!res.ok) throw Error(v.error || "Please try again");
  return v;
}
function App() {
  const [d, set] = state<Bag>(blank),
    [page, go] = state("Home"),
    [modal, show] = state(""),
    [f, setForm] = state<Bag>({}),
    [err, error] = state(""),
    [busy, lock] = state(false),
    [reg, register] = state(false),
    [mode, choose] = state("simplified"),
    [filter, search] = state(""),
    [ym, month] = state(""),
    [toast, msg] = state(""),
    [ready, loaded] = state(false);
  const { me, group: g, ledger: l, today, members: m = {}, groups } = d,
    u = me?.id,
    admin = g?.admins.includes(u),
    ids = Object.keys(m).filter((id) => !g?.inactive.includes(id)),
    items: Bag[] = g?.items || [],
    active = items.filter((i) => !["void", "rejected"].includes(i.status)),
    expenses = active.filter((i) => i.kind === "expense"),
    pending = active.filter((i) => i.status === "pending"),
    open = pending.find((i) => i.kind === "payment"),
    current = today.slice(0, 7),
    mo = ym || current,
    net = l?.net[u] || 0;
  const name = (id: string) => (id === u ? "You" : m[id]?.name || "Member");
  const update = (v: Bag) => setForm((old) => ({ ...old, ...v }));
  const change = (p: string) => {
    go(p);
    show("");
    search("");
    error("");
    month("");
    window.scrollTo(0, 0);
  };
  const popup = (s: string, b: Bag = {}) => {
    error("");
    setForm(b);
    show(s);
  };
  const notify = (s: string) => {
    msg(s);
    setTimeout(() => msg(""), 3200);
  };
  async function load(id = localStorage.board || "") {
    const data = await api("state", { id });
    set(data);
    if (data.group) localStorage.board = data.group.id;
  }
  useEffect(() => {
    load()
      .catch((e) => {
        if (!e.message.startsWith("Sign")) error(e.message);
      })
      .finally(() => loaded(true));
  }, []);
  useEffect(() => {
    if (!g || modal || busy) return;
    let valid = true;
    const tick = setInterval(() => {
      if (document.visibilityState === "visible")
        api("state", { id: g.id })
          .then((next) => {
            if (valid && next.group?.id === g.id) set(next);
          })
          .catch(() => {});
    }, 60000);
    return () => {
      valid = false;
      clearInterval(tick);
    };
  }, [g, modal, busy]);
  async function save(op: string, v: Bag = {}) {
    if (busy) return;
    lock(true);
    error("");
    try {
      const r = await api(op, { id: g?.id, version: g?.version, ...v });
      if (op === "logout") {
        setForm({});
        localStorage.removeItem("board");
        set(blank);
        change("Home");
        return;
      }
      await load(r.id || g?.id);
      if (["create", "demo", "join", "login", "register"].includes(op))
        change("Home");
      show("");
      notify(op === "refresh" ? "Updated" : "Saved");
    } catch (e: any) {
      error(e.message);
      if (e.message.includes("Sign in")) {
        set(blank);
        show("");
      }
    } finally {
      lock(false);
    }
  }
  function field(label: string, k: string, type = "text", extra: Bag = {}) {
    return (
      <label>
        {label}
        <input
          type={type}
          required
          value={f[k] ?? ""}
          onChange={(e) => update({ [k]: e.target.value })}
          {...extra}
        />
      </label>
    );
  }
  function select(label: string, k: string, opts: Bag) {
    return (
      <label>
        {label}
        <select
          value={f[k] || ""}
          onChange={(e) => update({ [k]: e.target.value, ...(k === "month" ? { value: undefined } : {}) })}
        >
          {Object.entries(opts).map(([a, b]) => (
            <option key={a} value={a}>
              {b}
            </option>
          ))}
        </select>
      </label>
    );
  }
  const people = Object.fromEntries(ids.map((id) => [id, name(id)]));
  function upload(label: string, key: string) {
    return (
      <label>
        {label}
        {f[key] ? " • Attached" : ""}
        <input
          type="file"
          accept="image/*"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            try {
              lock(true);
              const img = await createImageBitmap(file),
                canvas = document.createElement("canvas"),
                scale = Math.min(1, 1200 / Math.max(img.width, img.height));
              canvas.width = img.width * scale;
              canvas.height = img.height * scale;
              const ctx = canvas.getContext("2d")!;
              ctx.fillStyle = "#fff";
              ctx.fillRect(0, 0, canvas.width, canvas.height);
              ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
              update({ [key]: canvas.toDataURL("image/jpeg", 0.83) });
            } catch {
              error("Please choose a JPG or PNG image");
            } finally {
              lock(false);
            }
          }}
        />
      </label>
    );
  }
  function submit(title: string) {
    return (
      <button className="primary full" disabled={busy}>
        {busy ? "Working…" : title}
        <ArrowRight />
      </button>
    );
  }
  const fail = err && <p className="error">{err}</p>;
  const brand = (
    <div className="brand">
      <img src="/icon.svg" />
      BoardMate
    </div>
  );
  if (!ready) return <main>{brand}</main>;
  if (!me)
    return (
      <div className="welcome">
        <section>
          <div className="intro">
            {brand}
            <h1>
              Share a home.
              <br />
              Split the cost.
            </h1>
            <p>
              One place for house expenses, monthly contributions and settling
              up.
            </p>
            <img src="/house.svg" />
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              save(reg ? "register" : "login", f);
            }}
          >
            <h2>{reg ? "Create your account" : "Welcome back"}</h2>
            <p>
              {invite
                ? "Sign in to join your house."
                : "Manage your shared expenses in LKR."}
            </p>
            {reg && field("Display name", "name")}
            {field("Email", "email", "email")}
            {field("Password", "password", "password", {
              minLength: 8,
              placeholder: "At least 8 characters",
            })}
            {fail}
            {submit(reg ? "Create account" : "Sign in")}
            <button
              type="button"
              className="link"
              onClick={() => {
                register(!reg);
                error("");
              }}
            >
              {reg
                ? "Already a member? Sign in"
                : "New here? Create an account"}
            </button>
          </form>
        </section>
      </div>
    );
  const amount = cents(f.value),
    chosen: string[] = f.ids || [],
    shares: Bag = {},
    weights = chosen.map((id) => (f.split === "Equal" ? 1 : cents(f[id]))),
    total = weights.reduce((a, b) => a + b, 0);
  let used = 0,
    allocated = 0;
  chosen.forEach((id, j) => {
    used += weights[j];
    shares[id] =
      f.split === "Exact"
        ? weights[j]
        : Math.round((amount * used) / (total || 1)) - allocated;
    allocated += shares[id];
  });
  const months: string[] = [];
  if (g) {
    for (
      let dt = new Date(g.start + "-01T12:00Z");
      dt.toISOString().slice(0, 7) <= current;
      dt.setUTCMonth(dt.getUTCMonth() + 1)
    )
      months.unshift(dt.toISOString().slice(0, 7));
  }
  const fee = (mm: string) =>
    g?.fees[
      Object.keys(g.fees)
        .sort()
        .filter((k) => k <= mm)
        .pop() || ""
    ] || 0;
  const due = (mm: string) =>
    ids.filter((id) => g.joined[id] <= mm && fee(mm) > 0);
  const contribution = (id: string, mm: string) =>
    active.find(
      (i) => i.kind === "contribution" && i.payer === id && i.month === mm,
    );
  const contributed = (id: string, mm: string, pendingToo = false) =>
    active.filter((i) => i.kind === "contribution" && i.payer === id && i.month === mm &&
      (i.status === "confirmed" || (pendingToo && i.status === "pending")))
      .reduce((total, i) => total + i.amount, 0);
  const remaining = (id: string, mm: string) => Math.max(0, fee(mm) - contributed(id, mm, true));
  const collected = due(mo).filter((id) => contributed(id, mo) >= fee(mo)).length;
  const unpaid = months.filter(
    (mm) => due(mm).includes(u) && remaining(u, mm) > 0,
  );
  const checkable = (i: Bag) =>
    i.status === "pending" && (i.kind === "payment" ? i.to === u : admin);
  const alerts = pending.filter(checkable);
  const add = (kind = "expense", base: Bag = {}) =>
    popup(kind === "debt" ? "Personal debt" : "Add expense", {
      kind,
      payer: u,
      to: ids.find((id) => id !== u),
      source: "personal",
      category: "Food",
      date: today,
      split: "Equal",
      ids,
      ...base,
    });
  const box = (title: string, children: any) => (
    <section className="card">
      <h3>{title}</h3>
      {children}
    </section>
  );
  const empty = (s: string) => <p className="empty">{s}</p>;
  const avatar = (id: string) => (
    <span className={"avatar tone" + (Object.keys(m).indexOf(id) % 5)}>
      {(id === u ? me : m[id])?.avatar ? (
        <Picture id={g?.id || ""} code={(id === u ? me : m[id]).avatar} />
      ) : (m[id]?.name || me.name).slice(0, 2).toUpperCase()}
    </span>
  );
  function entry(i: Bag) {
    const Icon =
      cats[i.category] ||
      (
        { payment: ArrowLeftRight, contribution: Wallet, debt: Banknote } as Bag
      )[i.kind] ||
      ReceiptText;
    return (
      <button
        className="row"
        key={i.id}
        onClick={() => popup("Entry details", i)}
      >
        <span className={"badge " + i.category}>
          <Icon />
        </span>
        <span className="grow">
          {i.title}
          <small>
            {name(i.payer)}
            {i.to ? " → " + name(i.to) : ""} ·{" "}
            {i.date === today ? "Today" : i.date}
          </small>
        </span>
        <span className="right">
          {money(i.amount)}
          <small>
            {i.status === "recorded"
              ? sources[i.source] || "Personal debt"
              : i.status}
          </small>
        </span>
        <ChevronRight />
      </button>
    );
  }
  const bank = (id: string) =>
    m[id]?.account ? (
      <div className="info">
        <b>{m[id].holder}</b>
        <p>
          {m[id].bank} · {m[id].branch}
        </p>
        <button type="button" onClick={() => copy(m[id].account)}>
          {m[id].account} <Copy />
        </button>
        <Picture id={g.id} code={m[id].qr} />
      </div>
    ) : (
      empty("Bank details unavailable for this sample member.")
    );
  const copy = (s: string) =>
    navigator.clipboard
      ?.writeText(s)
      .then(() => notify("Copied"))
      .catch(() => window.prompt("Copy", s)) ?? window.prompt("Copy", s);
  const profile = () => popup("My profile", me);
  const options = () => popup("Groups", { code: invite, fee: "1000", day: 10 });
  const picker = (
    <select
      aria-label="Month"
      value={mo}
      onChange={(e) => month(e.target.value)}
    >
      {months.map((mm) => (
        <option value={mm} key={mm}>
          {monthName(mm)}
        </option>
      ))}
    </select>
  );
  const sum = (a: Bag[]) => a.reduce((v, i) => v + i.amount, 0);
  const period = expenses.filter((i) => i.date.startsWith(mo));
  const list = items
    .slice()
    .reverse()
    .filter((i) =>
      [i.title, i.category, i.date, i.note, i.kind, name(i.payer)]
        .join(" ")
        .toLowerCase()
        .includes(filter.toLowerCase()),
    );
  const fundCard = g && (
    <section className="fundcard">
      <div className="spread">
        <h3>Common fund</h3>
        <Wallet />
      </div>
      <h2>{money(l.fund - l.reserved)}</h2>
      <p>Available after reimbursements</p>
      <div className="track">
        <div
          style={{ width: (100 * collected) / (due(mo).length || 1) + "%" }}
        />
      </div>
      <div className="spread">
        <small>
          {collected} of {due(mo).length} paid
        </small>
        <small>{monthName(mo)}</small>
      </div>
      {page === "Home" && (
        <button className="full" onClick={() => change("Fund")}>
          View fund <ArrowRight />
        </button>
      )}
    </section>
  );
  const transfers: Transfer[] = l?.[mode] || [];
  const transferRows = (a: Transfer[]) =>
    a.map((t, j) => (
      <div className="row" key={j}>
        {avatar(t.from)}
        <span className="grow">
          {name(t.from)} → {name(t.to)}
          <small>{money(t.amount)}</small>
        </span>
        {t.from === u && !open ? (
          <button
            className="primary"
            onClick={() =>
              popup("Record transfer", {
                ...t,
                value: t.amount / 100,
                method: "Bank transfer",
              })
            }
          >
            Pay
          </button>
        ) : (
          <button onClick={() => popup("Member", m[t.to])}>Details</button>
        )}
      </div>
    ));
  const action = (title: string, fn: () => void) => (
    <button type="button" className="row" onClick={fn}>
      <span className="grow">{title}</span>
      <ChevronRight />
    </button>
  );
  const review = (decision: string) => save("review", { item: f.id, decision });
  const low = g && fee(current) > 0 && l.fund - l.reserved < fee(current);
  const dueNotice = unpaid.length > 0 && (
    <button
      className="notice"
      onClick={() =>
        popup("Contribution", { month: unpaid[unpaid.length - 1] })
      }
    >
      <Clock3 />
      <span>
        {unpaid.length} contribution{unpaid.length > 1 ? "s" : ""} outstanding ·
        Due on day {g.day}
      </span>
      <ChevronRight />
    </button>
  );
  const newExpense = (
    <button className="primary" onClick={() => add()}>
      <Plus />
      Add expense
    </button>
  );
  const filtered = period.filter((i) => !filter || i.date === filter);
  const summary = (title: string, v: number) => (
    <div className="spread line" key={title}>
      <span>{title}</span>
      <b>{money(v)}</b>
    </div>
  );
  function exportCsv() {
    const csv = [
      [
        "Date",
        "Type",
        "Description",
        "Payer or debtor",
        "Recipient",
        "Amount LKR",
        "Source",
        "Category",
        "Status",
        "Period",
        "Shares LKR",
        "Recorded by",
        "Notes",
      ],
      ...items.map((i) => [
        i.date,
        i.kind,
        i.title,
        m[i.payer]?.name,
        m[i.to]?.name,
        i.amount / 100,
        i.source,
        i.category,
        i.status,
        i.month,
        Object.entries(i.shares)
          .map(([id, v]) => m[id].name + " " + Number(v) / 100)
          .join(" | "),
        m[i.by]?.name,
        i.note,
      ]),
    ]
      .map((row) =>
        row
          .map(
            (x) =>
              '"' +
              String(x ?? "")
                .replace(/^[\s]*[=+@-]/, "'$&")
                .replaceAll('"', '""') +
              '"',
          )
          .join(","),
      )
      .join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(["\ufeff" + csv], { type: "text/csv" }),
    );
    a.download = "BoardMate-" + today + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  const primaryNav = (key: string) => {
    const Icon = nav[key];
    return (
      <button
        key={key}
        className={page === key ? "active" : ""}
        onClick={() => change(key)}
      >
        <Icon />
        {key}
      </button>
    );
  };
  const dataForm = (handler: () => void, content: any, title: string) => (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        handler();
      }}
    >
      {content}
      {submit(title)}
    </form>
  );
  const expenseForm = () =>
    dataForm(
      () => {
        if (f.kind === "expense" && f.source === "personal") {
          if (!chosen.length || total <= 0)
            return error("Select participants and shares");
          if (f.split === "Percentage" && total !== 10000)
            return error("Percentages must total 100");
          if (f.split === "Exact" && total !== amount)
            return error("Amounts must match total");
        }
        if (
          expenses.some(
            (i) =>
              i.amount === amount &&
              i.title === f.title &&
              i.date === f.date &&
              i.payer === f.payer,
          ) &&
          !confirm("Similar expense found. Add again?")
        )
          return;
        const {
          title,
          date,
          kind,
          payer,
          category,
          source,
          to,
          note,
          receipt,
        } = f;
        save("add", {
          title,
          date,
          kind,
          payer,
          category,
          source,
          to,
          note,
          receipt,
          amount,
          shares,
        });
      },
      <>
        {field("Description", "title", "text", {
          placeholder: "e.g. Dinner",
          maxLength: 85,
        })}
        <div className="pair">
          {field("Amount (Rs.)", "value", "number", {
            step: ".01",
            min: ".01",
          })}
          {field("Date", "date", "date", { max: today })}
        </div>
        {f.kind === "expense" ? (
          <>
            {select("Payment source", "source", sources)}
            <div className="pair">
              {select("Paid by", "payer", people)}
              {select(
                "Category",
                "category",
                Object.fromEntries(Object.keys(cats).map((c) => [c, c])),
              )}
            </div>
            {f.source === "personal" ? (
              <>
                {select("Split method", "split", {
                  Equal: "Equally",
                  Exact: "Exact amounts",
                  Percentage: "Percentages",
                  Shares: "Weighted shares",
                })}
                <div className="spread">
                  <b>Split between</b>
                  <button
                    type="button"
                    onClick={() =>
                      update({ ids: chosen.length === ids.length ? [] : ids })
                    }
                  >
                    {chosen.length === ids.length ? "Clear all" : "Everyone"}
                  </button>
                </div>
                {ids.map((id) => (
                  <div className="split" key={id}>
                    <label>
                      <input
                        type="checkbox"
                        checked={chosen.includes(id)}
                        onChange={(e) =>
                          update({
                            ids: e.target.checked
                              ? [...chosen, id]
                              : chosen.filter((a) => a !== id),
                          })
                        }
                      />
                      {name(id)}
                    </label>
                    {chosen.includes(id) && (
                      <>
                        {f.split !== "Equal" && (
                          <input
                            aria-label={name(id) + " share"}
                            type="number"
                            required
                            min="0"
                            step=".01"
                            value={f[id] ?? ""}
                            onChange={(e) => update({ [id]: e.target.value })}
                          />
                        )}
                        {money(shares[id])}
                      </>
                    )}
                  </div>
                ))}
              </>
            ) : (
              <p>
                {f.source === "claim"
                  ? "Reserves money for reimbursement."
                  : "Deducts directly from the fund."}{" "}
                Available {money(l.fund - l.reserved)}. No personal debts.
              </p>
            )}
          </>
        ) : (
          <>
            {select("Who owes money?", "payer", people)}
            {select("Owed to", "to", people)}
          </>
        )}
        {field("Notes (optional)", "note", "text", {
          required: false,
          maxLength: 400,
        })}
        {upload("Receipt (optional)", "receipt")}
      </>,
      "Save " + f.kind,
    );
  function dialog() {
    switch (modal) {
      case "Groups":
        return (
          <>
            {groups.map((h: Bag) => (
              <button
                key={h.id}
                className="row"
                onClick={async () => {
                  await load(h.id);
                  change("Home");
                }}
              >
                {h.name}
                {h.id === g?.id && <Check />}
              </button>
            ))}
            {!me.qr ? (
              <>
                {action(
                  "Complete your bank profile to create or join",
                  profile,
                )}
              </>
            ) : (
              <>
                {dataForm(
                  () => save("join", { code: f.code?.split("join=").pop() }),
                  field("Invite code or link", "code"),
                  "Join group",
                )}
                <hr />
                {dataForm(
                  () =>
                    save("create", {
                      name: f.name,
                      fee: cents(f.fee),
                      day: +f.day,
                    }),
                  <>
                    {field("Group name", "name")}
                    {field(
                      "Monthly amount (Rs. • 0 to disable)",
                      "fee",
                      "number",
                      { min: 0, step: ".01" },
                    )}
                    {field("Due day", "day", "number", { min: 1, max: 28 })}
                  </>,
                  "Create group",
                )}
              </>
            )}
            {action("Create a sample house", () => save("demo"))}
          </>
        );
      case "My profile":
        const bankOptions = Object.keys(bankBranches);
        const selectedBank = f.bank || "";
        const selectedBranches = bankBranches[selectedBank] || [];
        const selectedBranch = f.branch || "";
        return (
          <>
            {dataForm(
              () =>
                save("profile", {
                  ...f,
                  bank:
                    f.bank === OTHER_OPTION ? f.bankOther : f.bank,
                  branch:
                    f.branch === OTHER_OPTION ? f.branchOther : f.branch,
                }),
              <>
                {field("Display name", "name")}
                {field("Phone (optional)", "phone", "tel", { required: false })}
                {upload("Profile picture (optional)", "avatar")}
                {f.avatar && <Picture id={g?.id || ""} code={f.avatar} />}
                <h3>Bank details</h3>
                <p>
                  These details and your QR are visible to members of your
                  groups.
                </p>
                {field("Account holder", "holder")}
                {field("Account number", "account")}
                <label>
                  Bank
                  <select
                    required
                    value={selectedBank}
                    onChange={(e) =>
                      update({
                        bank: e.target.value,
                        bankOther: "",
                        branch: "",
                        branchOther: "",
                      })
                    }
                  >
                    <option value="">Select a bank</option>
                    {!bankOptions.includes(selectedBank) &&
                      selectedBank !== OTHER_OPTION &&
                      selectedBank && (
                        <option value={selectedBank}>{selectedBank}</option>
                      )}
                    {bankOptions.map((bankName) => (
                      <option key={bankName} value={bankName}>
                        {bankName}
                      </option>
                    ))}
                    <option value={OTHER_OPTION}>Other / not listed</option>
                  </select>
                </label>
                {selectedBank === OTHER_OPTION &&
                  field("Bank name", "bankOther")}
                <label>
                  Branch
                  <select
                    required
                    value={selectedBranch}
                    onChange={(e) =>
                      update({
                        branch: e.target.value,
                        branchOther: "",
                      })
                    }
                  >
                    <option value="">Select a branch</option>
                    {!selectedBranches.includes(selectedBranch) &&
                      selectedBranch !== OTHER_OPTION &&
                      selectedBranch && (
                        <option value={selectedBranch}>
                          {selectedBranch}
                        </option>
                      )}
                    {selectedBranches.map((branchName) => (
                      <option key={branchName} value={branchName}>
                        {branchName}
                      </option>
                    ))}
                    <option value={OTHER_OPTION}>Other / not listed</option>
                  </select>
                </label>
                {selectedBranch === OTHER_OPTION &&
                  field("Branch name", "branchOther")}
                {upload("Payment QR image", "qr")}
                {f.qr && <Picture id={g?.id || ""} code={f.qr} />}
              </>,
              "Save profile",
            )}
            {action("Sign out", () => save("logout"))}
          </>
        );
      case "Add expense":
      case "Personal debt":
        return expenseForm();
      case "Member":
        return (
          <>
            <h3>{f.name}</h3>
            {f.avatar && <Picture id={g.id} code={f.avatar} />}
            {bank(f.id)}
            {g.owner === u && f.id !== u && (
              <>
                {action(
                  g.admins.includes(f.id)
                    ? "Remove admin rights"
                    : "Make administrator",
                  () => save("promote", { target: f.id }),
                )}
                {action(
                  "Remove member",
                  () =>
                    confirm("Remove this member and rotate invite?") &&
                    save("remove", { target: f.id }),
                )}
              </>
            )}
          </>
        );
      case "Record transfer":
        return dataForm(
          () =>
            save("add", {
              kind: "payment",
              title: f.method,
              to: f.to,
              mode,
              amount,
              receipt: f.receipt,
            }),
          <>
            <h3>Pay {name(f.to)}</h3>
            <p>
              Send the money outside BoardMate first. The receiver must confirm
              before balances change.
            </p>
            {field("Amount (Rs.)", "value", "number", {
              min: 0.01,
              max: f.amount / 100,
              step: ".01",
            })}
            {select("Method", "method", {
              "Bank transfer": "Bank transfer",
              Cash: "Cash",
            })}
            {f.method !== "Cash" && bank(f.to)}
            {upload("Receipt (optional)", "receipt")}
          </>,
          "Mark as sent",
        );
      case "Contribution":
        return dataForm(
          () =>
            save("add", {
              title: "Monthly boarding fee",
              kind: "contribution",
              month: f.month,
              amount: cents(f.value ?? remaining(u, f.month) / 100),
              receipt: f.receipt,
            }),
          <>
            {select(
              "Contribution month",
              "month",
              Object.fromEntries(unpaid.map((mm) => [mm, monthName(mm)])),
            )}
            <h3>
              Monthly boarding fee: {money(remaining(u, f.month))} remaining
            </h3>
            <p>
              Transfer outside BoardMate or pay cash, then submit for
              verification.
            </p>
            <p>Pay {name(g.owner)}. You can pay in parts, for example Rs. 7,000 now and Rs. 1,000 later.</p>
            {summary("Monthly fee", fee(f.month))}
            {summary("Confirmed payments", contributed(u, f.month))}
            {summary("Awaiting confirmation", contributed(u, f.month, true) - contributed(u, f.month))}
            <label>
              Amount paid (Rs.)
              <input type="number" required min="0.01" step="0.01"
                max={remaining(u, f.month) / 100}
                value={f.value ?? remaining(u, f.month) / 100}
                onChange={(e) => update({ value: e.target.value })} />
            </label>
            {bank(g.owner)}
            {upload("Receipt (optional)", "receipt")}
          </>,
          "I have paid",
        );
      case "Entry details":
        return (
          <>
            <h2>{f.title}</h2>
            <h3>{money(f.amount)}</h3>
            <p>
              {f.date} · {f.status} · {f.category || f.kind}
            </p>
            <p>
              {name(f.payer)} {f.to ? " → " + name(f.to) : ""} ·{" "}
              {sources[f.source] || f.month || f.mode}{" "}
            </p>
            <p>
              Recorded by {name(f.by)}
              {f.reviewer ? " · Reviewed by " + name(f.reviewer) : ""}
            </p>
            {f.note && <p>{f.note}</p>}
            {Object.keys(f.shares).map((id) => summary(name(id), f.shares[id]))}
            {f.receipt && <Picture id={g.id} code={f.receipt} />}
            {f.source === "claim" && f.status === "pending" && bank(f.payer)}
            {f.status === "pending" &&
              f.payer === u &&
              !checkable(f) &&
              action(
                "Withdraw submission",
                () =>
                  confirm("Withdraw this pending entry?") && review("rejected"),
              )}
            {admin &&
              f.kind === "expense" &&
              f.status === "recorded" &&
              action(
                g.repeats[f.id]
                  ? "Stop monthly repeat · next " + g.repeats[f.id]
                  : "Repeat automatically each month",
                () =>
                  confirm(
                    g.repeats[f.id]
                      ? "Stop future entries?"
                      : "Record this expense every month starting one month from today, with the same amount, source and people?",
                  ) && save("repeat", { item: f.id }),
              )}
            {checkable(f) && (
              <div className="pair">
                <button onClick={() => review("rejected")}>Reject</button>
                <button
                  className="primary"
                  onClick={() =>
                    confirm("Confirm money changed hands?") &&
                    review("confirmed")
                  }
                >
                  {f.source === "claim" ? "Reimbursed" : "Confirm receipt"}
                </button>
              </div>
            )}
            {f.kind === "expense" &&
              action("Repeat expense today", () =>
                add("expense", {
                  title: f.title,
                  value: f.amount / 100,
                  category: f.category,
                  source: f.source,
                  ids: Object.keys(f.shares).filter((k) => ids.includes(k)),
                  ...(f.shares &&
                    Object.fromEntries(
                      Object.entries(f.shares).map(([k, v]) => [
                        k,
                        Number(v) / 100,
                      ]),
                    )),
                  split: "Exact",
                }),
              )}
            {f.status !== "void" &&
              ["expense", "debt"].includes(f.kind) &&
              (admin || f.by === u) &&
              action(
                "Reverse entry",
                () =>
                  confirm("Reverse this entry? History will be retained.") &&
                  review("void"),
              )}
            {action("Raise a dispute", () => {
              const reason = prompt("Describe the problem for the group");
              if (reason) save("dispute", { item: f.id, reason });
            })}
          </>
        );
      case "Activity":
        return (
          <>
            {dueNotice}
            {alerts.map(entry)}
            <h3>Group activity</h3>
            {g.events
              .slice()
              .reverse()
              .map((t: string, i: number) => (
                <p key={i}>{t}</p>
              ))}
          </>
        );
      case "Group settings":
        return dataForm(
          () =>
            save("settings", { name: f.name, day: +f.day, fee: cents(f.fee) }),
          <>
            {field("Name", "name")}
            {field("Due day", "day", "number", { min: 1, max: 28 })}
            {field("Monthly amount from next month", "fee", "number", {
              min: 0,
              step: ".01",
            })}
          </>,
          "Save changes",
        );
      case "More":
        return (
          <>
            {Object.keys(nav)
              .slice(3)
              .map((key) => action(key, () => change(key)))}
            {action("Groups", options)}
            {action("My profile", profile)}
          </>
        );
    }
  }
  return (
    <div className="layout">
      <aside>
        {brand}
        <button className="group" onClick={options}>
          <House />
          <span className="grow">
            {g?.name || "Groups"}
            <small>
              {g?.demo ? "Demo · " : ""}
              {ids.length} members
            </small>
          </span>
          <ChevronRight />
        </button>
        {g && Object.keys(nav).map(primaryNav)}
        <div className="spacer" />
        <button onClick={profile}>
          {avatar(u)}
          {me.name}
        </button>
        <button onClick={() => save("logout")}>
          <LogOut />
          Sign out
        </button>
      </aside>
      <main>
        <header>
          <button className="mobgroup" onClick={options}>
            <img src="/icon.svg" />
            {g?.name || "BoardMate"} ▾
          </button>
          <span className="desktop">
            {new Date(today + "T12:00").toLocaleDateString("en-GB", {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}
          </span>
          <div className="spacer" />
          {g && (
            <>
              <button
                title="Refresh"
                onClick={() =>
                  load()
                    .then(() => notify("Updated"))
                    .catch((e) => error(e.message))
                }
              >
                <RefreshCw />
              </button>
              <button title="Activity" onClick={() => popup("Activity")}>
                <Bell />
                {alerts.length + unpaid.length > 0 && (
                  <sup>{alerts.length + unpaid.length}</sup>
                )}
              </button>
            </>
          )}
          <button onClick={profile}>{avatar(u)}</button>
        </header>
        {!modal && fail}
        {!g ? (
          <section className="card start">
            <h1>Welcome, {me.name}</h1>
            <p>
              Create a group or join your friends. Add your bank details and QR
              first, or explore with sample data.
            </p>
            {action("Set up profile", profile)}
            {action("Create or join a group", options)}
            {action("Try a sample house", () => save("demo"))}
            {action("Sign out", () => save("logout"))}
          </section>
        ) : (
          <>
            <div className="heading">
              <h1>
                {page === "Home" ? "Hello, " + me.name.split(" ")[0] : page}
              </h1>
              {["Fund", "Reports"].includes(page) ? picker : newExpense}
            </div>
            {invite && invite !== g.invite && (
              <button className="notice" onClick={options}>
                Open group invitation
              </button>
            )}
            {page === "Home" && (
              <>
                <div className="columns">
                  <section className="hero">
                    <div>
                      <span>Your net balance</span>
                      <h1>{money(Math.abs(net))}</h1>
                      <p>
                        {net > 0
                          ? "You’re owed money"
                          : net < 0
                            ? "You owe the group"
                            : "You’re all settled"}
                      </p>
                      <button onClick={() => change("Settle up")}>
                        Settle up <ArrowUpRight />
                      </button>
                    </div>
                  </section>
                  {fundCard}
                </div>
                {box("Monthly boarding fee transfer", <>{bank(g.owner)}{dueNotice}</>)}
                {low && (
                  <button className="notice" onClick={() => change("Fund")}>
                    Low fund balance · {money(l.fund - l.reserved)} available
                  </button>
                )}
                {alerts.length > 0 && (
                  <button className="notice" onClick={() => popup("Activity")}>
                    {alerts.length} awaiting your confirmation
                  </button>
                )}
                <div className="columns">
                  <section className="card">
                    <div className="spread">
                      <h3>Recent expenses</h3>
                      <button
                        className="link"
                        onClick={() => change("Expenses")}
                      >
                        View all <ArrowRight />
                      </button>
                    </div>
                    {expenses.length
                      ? expenses.slice(-5).reverse().map(entry)
                      : empty(
                          "No expenses yet. Add your first shared purchase.",
                        )}
                  </section>
                  <div>
                    {box(
                      "This month",
                      <>
                        {summary("Group spending", sum(period))}
                        {summary(
                          "Your personal share",
                          period.reduce((v, i) => v + (i.shares[u] || 0), 0),
                        )}
                        {summary(
                          "From the fund",
                          sum(period.filter((i) => i.source !== "personal")),
                        )}
                        {action("Spending report", () => change("Reports"))}
                      </>,
                    )}
                    {box(
                      "Quick actions",
                      <>
                        {action("Add personal debt", () => add("debt"))}
                        {action("Members & bank details", () =>
                          change("Members"),
                        )}
                      </>,
                    )}
                  </div>
                </div>
              </>
            )}
            {page === "Expenses" && (
              <section className="card">
                <div className="spread">
                  <h3>Transaction history</h3>
                  <button onClick={() => add("debt")}>+ Personal debt</button>
                </div>
                <input
                  placeholder="Search name, category, date or type"
                  value={filter}
                  onChange={(e) => search(e.target.value)}
                />
                {list.length ? list.map(entry) : empty("No matching records")}
              </section>
            )}
            {page === "Settle up" && (
              <>
                <section className="card">
                  <div className="tabs">
                    {["original", "simplified"].map((t) => (
                      <button
                        className={mode === t ? "selected" : ""}
                        onClick={() => choose(t)}
                        key={t}
                      >
                        {t === "original" ? "Original debts" : "Simplified"} (
                        {l[t].length})
                      </button>
                    ))}
                  </div>
                  <p>
                    {mode === "original"
                      ? "Open balances between pairs, after confirmed settlements."
                      : "Suggested transfers based on everyone’s net balance. A confirmed simplified transfer recalculates remaining routes. The original purchases stay in history."}
                  </p>
                  {open && (
                    <>
                      <p>
                        A payment is awaiting confirmation. Further transfers
                        are paused to avoid paying twice.
                      </p>
                      {entry(open)}
                    </>
                  )}
                  {transfers.length
                    ? transferRows(transfers)
                    : empty("No transfers required.")}
                  {admin &&
                    !transfers.length &&
                    l.original.length > 0 &&
                    action(
                      "Clear balanced cycle without cash",
                      () =>
                        confirm("Clear these offsetting debts?") &&
                        save("add", {
                          kind: "offset",
                          title: "Balanced cycle cleared",
                          amount: 0,
                        }),
                    )}
                </section>
                {box(
                  "Member balances",
                  ids.map((id) => summary(name(id), l.net[id])),
                )}
              </>
            )}
            {page === "Fund" && (
              <>
                <div className="columns">
                  {box(
                    "Fund balance today",
                    <>
                      {summary("Confirmed balance", l.fund)}
                      {summary("Pending reimbursements", l.reserved)}
                      {summary("Available", l.fund - l.reserved)}
                      <p>
                        Due on day {g.day} · {money(fee(mo))} per member
                      </p>
                      {dueNotice}
                    </>,
                  )}
                  {fundCard}
                </div>
                {box("Monthly boarding fee transfer", <>{bank(g.owner)}{dueNotice}</>)}
                {box(
                  "Contributions · " + monthName(mo),
                  due(mo).length
                    ? due(mo).map((id) => {
                        const i = contribution(id, mo);
                        return (
                          <button
                            className="row"
                            key={id}
                            onClick={() =>
                              id === u && remaining(id, mo) > 0
                                ? popup("Contribution", { month: mo })
                                : i ? popup("Entry details", i) : popup("Member", m[id])
                            }
                          >
                            {avatar(id)}
                            <span className="grow">{name(id)}</span>
                            <small>
                              {contributed(id, mo) >= fee(mo) ? "Paid" : contributed(id, mo, true) > 0
                                ? `${money(contributed(id, mo))} confirmed ? ${money(remaining(id, mo))} remaining` :
                                (mo + "-" + String(g.day).padStart(2, "0") <
                                today
                                  ? "Overdue"
                                  : "Unpaid")}
                            </small>
                            <ChevronRight />
                          </button>
                        );
                      })
                    : empty("No monthly contributions for this period."),
                )}
                {box(
                  "Fund purchases and claims",
                  period.filter((i) => i.source !== "personal").map(entry),
                )}
              </>
            )}
            {page === "Members" && (
              <>
                {admin &&
                  !g.demo &&
                  box(
                    "Invite a member",
                    <>
                      <p>
                        Anyone with this link can join and view group records
                        and bank details. Share privately.
                      </p>
                      <button
                        onClick={() =>
                          copy(location.origin + "/?join=" + g.invite)
                        }
                      >
                        Copy invite link <Copy />
                      </button>{" "}
                      <button
                        onClick={() =>
                          confirm("Disable previous invite?") && save("rotate")
                        }
                      >
                        Reset link
                      </button>
                    </>,
                  )}
                {box(
                  "House members",
                  ids.map((id) => (
                    <button
                      key={id}
                      className="row"
                      onClick={() => popup("Member", m[id])}
                    >
                      {avatar(id)}
                      <span className="grow">{m[id].name}</span>
                      <small>
                        {g.owner === id
                          ? "Fund manager"
                          : g.admins.includes(id)
                            ? "Admin"
                            : "Resident"}
                      </small>
                      <ChevronRight />
                    </button>
                  )),
                )}
              </>
            )}
            {page === "Reports" && (
              <>
                {box(
                  "Spending breakdown",
                  <>
                    <label>
                      Filter by day (optional)
                      <input
                        type="date"
                        value={filter}
                        onChange={(e) => {
                          search(e.target.value);
                          if (e.target.value) month(e.target.value.slice(0, 7));
                        }}
                      />
                    </label>
                    {summary("Group expenses", sum(filtered))}
                    {summary(
                      "Your share of personal purchases",
                      filtered.reduce((v, i) => v + (i.shares[u] || 0), 0),
                    )}
                    {Object.keys(cats).map((k) => {
                      const v = sum(filtered.filter((i) => i.category === k));
                      return (
                        v > 0 && (
                          <div key={k}>
                            {summary(k, v)}
                            <div className="track">
                              <div
                                style={{
                                  width: (v / sum(filtered)) * 100 + "%",
                                }}
                              />
                            </div>
                          </div>
                        )
                      );
                    })}
                  </>,
                )}
                {box(
                  "Purchases by member",
                  ids.map((id) =>
                    summary(
                      name(id),
                      sum(filtered.filter((i) => i.payer === id)),
                    ),
                  ),
                )}
                <button onClick={exportCsv}>
                  <Download />
                  All records (CSV)
                </button>{" "}
                <button onClick={() => window.print()}>Print / PDF</button>
              </>
            )}
            {page === "Settings" &&
              Object.keys(g.repeats).length > 0 &&
              box(
                "Monthly repeats",
                Object.keys(g.repeats).map((id) =>
                  action(
                    items.find((i) => i.id === id)?.title +
                      " · " +
                      g.repeats[id],
                    () =>
                      popup(
                        "Entry details",
                        items.find((i) => i.id === id),
                      ),
                  ),
                ),
              )}
            {page === "Settings" &&
              box(
                "Manage",
                <>
                  {action("My profile and payment QR", profile)}
                  {action("Create, join or switch groups", options)}
                  {admin &&
                    action("Group settings", () =>
                      popup("Group settings", {
                        name: g.name,
                        day: g.day,
                        fee: g.fees[Object.keys(g.fees).sort().pop()!] / 100,
                      }),
                    )}
                  {action("View activity", () => popup("Activity"))}
                  {action("Sign out", () => save("logout"))}
                </>,
              )}
          </>
        )}
      </main>
      {g && (
        <nav>
          {primaryNav("Home")}
          {primaryNav("Expenses")}
          <button className="plus" onClick={() => add()}>
            <Plus />
          </button>
          {primaryNav("Settle up")}
          <button onClick={() => popup("More")}>
            <Ellipsis />
            More
          </button>
        </nav>
      )}
      {modal && (
        <div
          className="overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) show("");
          }}
        >
          <section className="dialog" key={modal}>
            <div className="spread">
              <h2>{modal}</h2>
              <button aria-label="Close" onClick={() => show("")}>
                <X />
              </button>
            </div>
            {dialog()}
            {fail}
          </section>
        </div>
      )}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
function Picture({ id, code }: { id: string; code: string }) {
  const [url, set] = state("");
  useEffect(() => {
    let live = true;
    set("");
    if (code.startsWith("data:image/")) { set(code); return; }
    api("picture", { id, key: code })
      .then((r) => { if (live) set(r.url); })
      .catch(() => { if (live) set(""); });
    return () => { live = false; };
  }, [id, code]);
  return url ? <img className="picture" src={url} alt="Uploaded photo or payment QR" /> : null;
}
createRoot(document.getElementById("root")!).render(<App />);
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");
