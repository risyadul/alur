import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { ConvexHttpClient } from "convex/browser";
import { anyApi } from "convex/server";

// Run against the local app and its development deployment, never production.
const origin = process.env.ALUR_TEST_URL || "http://localhost:3100";
assert.ok(["localhost", "127.0.0.1"].includes(new URL(origin).hostname));
const env = readFileSync(new URL("../.env.local", import.meta.url), "utf8");
const deployment = env.match(/^CONVEX_DEPLOYMENT=["']?dev:([^\s"']+)/m)?.[1];
const convexUrl = env.match(/^NEXT_PUBLIC_CONVEX_URL=["']?([^\s"']+)/m)?.[1];
assert.ok(
  deployment && new URL(convexUrl).hostname === `${deployment}.convex.cloud`,
);
const client = new ConvexHttpClient(convexUrl);
const session = `alur-date-regression-${process.pid}`;
let flowId;

function browser(...args) {
  return execFileSync("agent-browser", ["--session", session, ...args], {
    encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe"],
  }).trim();
}

function evaluate(source) {
  return JSON.parse(browser("eval", source));
}

function click(name) {
  function reference() {
    const { data } = JSON.parse(browser("snapshot", "-i", "--json"));
    const match = Object.entries(data.refs).find(
      ([, ref]) => ref.role === "button" && ref.name === name,
    );
    assert.ok(match, `Button not found: ${name}`);
    return `@${match[0]}`;
  }
  browser("scrollintoview", reference());
  browser("click", reference());
  browser("snapshot", "-i");
}

function chooseDate(label, date) {
  click(`Buka kalender: ${label}`);
  browser("fill", 'input[aria-label="Tahun kalender"]', date.slice(0, 4));
  browser("select", 'select[aria-label="Bulan kalender"]', date.slice(5, 7));
  click(
    new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(`${date}T00:00:00Z`)),
  );
  const value = evaluate(
    `document.querySelector('input[aria-label=${JSON.stringify(label)}]').value`,
  );
  assert.equal(value, date, `${label}: calendar choice must update the form`);
}

async function readPlanning() {
  return (await client.query(anyApi.flows.get, { id: flowId })).planning;
}

try {
  const planning = {
    schemaVersion: 1,
    targetDate: "2027-12-31",
    milestones: [
      {
        id: "calendar-m",
        name: "Milestone uji kalender",
        startDate: "2027-12-01",
        endDate: "2027-12-31",
        definitionOfDone: [],
      },
    ],
    tasks: [
      {
        id: "calendar-t",
        title: "Tugas uji kalender",
        milestoneIds: ["calendar-m"],
        priority: "P1",
        status: "todo",
        dueDate: "2027-12-31",
        dependencies: [],
      },
    ],
  };
  flowId = await client.mutation(anyApi.flows.create, {
    name: "Uji regresi kalender (sementara)",
    tujuan: "Data pengujian otomatis",
    planning,
  });
  browser("open", `${origin}/f/${flowId}`);
  browser("wait", "--text", "Ubah target");
  click("Ubah target");
  click("Buka kalender: Tanggal target");
  assert.equal(evaluate("!!document.querySelector('[data-calendar]')"), true);
  browser("press", "Escape");
  assert.equal(
    evaluate("!!document.querySelector('[role=dialog]')"),
    true,
    "Escape from calendar must preserve the enclosing dialog",
  );
  assert.equal(evaluate("!!document.querySelector('[data-calendar]')"), false);
  click("Buka kalender: Tanggal target");
  browser("press", "ArrowRight");
  browser("press", "Enter");
  assert.equal(
    evaluate(
      "document.querySelector('input[aria-label=\"Tanggal target\"]').value",
    ),
    "2028-01-01",
  );
  chooseDate("Tanggal target", "2027-12-21");
  assert.equal(
    evaluate("!!document.querySelector('[role=dialog]')"),
    true,
    "choosing a date must leave the editor open",
  );
  click("Simpan target");
  browser("wait", "--fn", "!document.querySelector('[role=dialog]')");
  assert.equal((await readPlanning()).targetDate, "2027-12-21");
  console.log("PASS: target dialog applies and saves a calendar selection");

  click("Susun");
  chooseDate("Target selesai", "2027-12-20");
  click("Simpan target");
  browser("wait", "--text", "20 Des 2027");
  assert.equal((await readPlanning()).targetDate, "2027-12-20");
  click("Ubah milestone");
  chooseDate("Mulai", "2027-12-02");
  chooseDate("Selesai", "2027-12-30");
  click("Simpan");
  browser("wait", "--fn", "!document.querySelector('[role=dialog]')");
  const milestone = (await readPlanning()).milestones[0];
  assert.equal(milestone.startDate, "2027-12-02");
  assert.equal(milestone.endDate, "2027-12-30");
  console.log("PASS: inline target and both milestone dates persist");

  click(
    "Tugas uji kalender 31 Des 2027 · PIC belum ditentukan · P1 · Belum dimulai",
  );
  chooseDate("Mulai (opsional)", "2027-12-03");
  chooseDate("Tenggat", "2027-12-29");
  click("Simpan");
  browser("wait", "--fn", "!document.querySelector('[role=dialog]')");
  assert.equal((await readPlanning()).tasks[0].dueDate, "2027-12-29");
  assert.equal((await readPlanning()).tasks[0].startDate, "2027-12-03");
  browser("reload");
  browser("wait", "--text", "20 Des 2027");
  assert.equal((await readPlanning()).tasks[0].dueDate, "2027-12-29");
  console.log("PASS: task calendar change survives saving and reload");
  click("Susun");
  click(
    "Tugas uji kalender 29 Des 2027 · PIC belum ditentukan · P1 · Belum dimulai",
  );
  click("Buka kalender: Mulai (opsional)");
  click("Kosongkan");
  click("Simpan");
  browser("wait", "--fn", "!document.querySelector('[role=dialog]')");
  assert.equal((await readPlanning()).tasks[0].startDate, undefined);
  console.log("PASS: optional task start date can be cleared");

  browser("open", origin);
  browser("wait", "--text", "Buat alur");
  click("Buat alur");
  browser("select", '[role="dialog"] select', "planning");
  browser("snapshot", "-i");
  chooseDate("Tanggal target (wajib)", "2028-02-29");
  assert.equal(
    evaluate(
      "document.querySelector('input[aria-label=\"Tanggal target (wajib)\"]').value",
    ),
    "2028-02-29",
  );
  click("Buka kalender: Tanggal target (wajib)");
  click("Bulan sebelumnya");
  assert.equal(
    evaluate(
      "document.querySelector('select[aria-label=\"Bulan kalender\"]').value",
    ),
    "01",
  );
  click("Bulan berikutnya");
  assert.equal(
    evaluate(
      "document.querySelector('select[aria-label=\"Bulan kalender\"]').value",
    ),
    "02",
  );
  click("Hari ini");
  assert.equal(
    evaluate(
      "document.querySelector('input[aria-label=\"Tanggal target (wajib)\"]').value",
    ),
    new Intl.DateTimeFormat("en-CA").format(new Date()),
  );
  click("Batal");
  console.log(
    "PASS: blank creation calendar supports month/year changes and leap day",
  );
} catch (error) {
  console.error(browser("snapshot", "-i").slice(-6000));
  throw error;
} finally {
  if (flowId) {
    await client.mutation(anyApi.flows.removeFlow, { id: flowId });
    assert.equal(await client.query(anyApi.flows.get, { id: flowId }), null);
  }
  browser("close");
}
