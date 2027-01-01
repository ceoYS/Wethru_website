// Node.js 24의 메모리 SQLite에 실제 마이그레이션과 쿼리를 실행합니다.
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { after } from "node:test";

export function createDiagnosisDb() {
  const sql = new DatabaseSync(":memory:");
  after(() => sql.close());
  sql.exec(readFileSync(new URL("../diagnosis-migrations/0001_diagnosis_submissions.sql", import.meta.url), "utf8"));
  return {
    prepare(text) {
      const statement = sql.prepare(text);
      return {
        bind(...args) {
          return { run: async () => ({ success: true, meta: statement.run(...args) }) };
        },
      };
    },
    submissions: () => sql.prepare("SELECT * FROM diagnosis_submissions").all(),
  };
}

export function createScheduleDb() {
  const sql = new DatabaseSync(":memory:");
  sql.exec(readFileSync(new URL("../migrations/0001_schedule.sql", import.meta.url), "utf8"));
  return {
    close: () => sql.close(),
    prepare(text) {
      return {
        text, args: [],
        bind(...args) { return { text, args }; },
      };
    },
    async batch(queries) {
      sql.exec("BEGIN");
      try {
        const result = queries.map(({ text, args }) => {
          const statement = sql.prepare(text);
          if (statement.columns().length) return { success: true, results: statement.all(...args) };
          return { success: true, results: [], meta: statement.run(...args) };
        });
        sql.exec("COMMIT");
        return result;
      } catch (error) {
        sql.exec("ROLLBACK");
        throw error;
      }
    },
  };
}
