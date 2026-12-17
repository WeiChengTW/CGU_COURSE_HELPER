const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const rules = require("../lib/sqlite_rules.js");

const root = path.resolve(__dirname, "..");
const database = path.join(root, "cgu_courses.db");
const source = { kind: "github_raw_sqlite", path: "cgu_courses.db" };
const sqliteHeader = new TextEncoder().encode("SQLite format 3\0");

test("rejects responses that are not SQLite before starting the reader", async () => {
  await assert.rejects(rules.open(new TextEncoder().encode("404: Not Found"), null, source), /檔案格式不是 SQLite/);
});

test("reads CGU rules from SQLite with writes disabled", { skip: !fs.existsSync(database) }, async () => {
  let closed = false;
  class Database {
    constructor(bytes) {
      assert.equal(new TextDecoder().decode(bytes.subarray(0, 16)), "SQLite format 3\0");
      this.db = new DatabaseSync(database, { readOnly: true });
    }

    run(sql) {
      this.db.exec(sql);
      assert.equal(this.db.prepare("PRAGMA query_only").get().query_only, 1);
    }

    exec(sql, params) {
      const statement = this.db.prepare(sql);
      const rows = statement.all(...params);
      if (!rows.length) return [];
      return [{ columns: Object.keys(rows[0]), values: rows.map(Object.values) }];
    }

    close() {
      this.db.close();
      closed = true;
    }
  }

  const actual = await rules.open(sqliteHeader, async () => ({ Database }), source);
  const db = new DatabaseSync(database, { readOnly: true });
  try {
    assert.equal(actual.departments.length, db.prepare("SELECT COUNT(*) AS count FROM departments").get().count);
    assert.deepEqual(actual.general.map((item) => item.entryYear), db.prepare(
      "SELECT DISTINCT academic_year AS year FROM general_requirements ORDER BY academic_year",
    ).all().map((row) => row.year));
    assert.ok(actual.programs.some((item) => item.coverage === "source_backed"));
    assert.ok(actual.courses.length > 0);
    assert.equal(actual.departments.filter((d) => !d.officialUrl).length, 0);
    assert.deepEqual(actual.source, source);
  } finally {
    db.close();
  }
  assert.equal(closed, true);
});
