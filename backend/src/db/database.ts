import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import initSqlJs, { type Database as SqlJsDatabase } from "sql.js";
import pg from "pg";
import { getConfig, IS_SERVERLESS } from "../config.js";

const require = createRequire(import.meta.url);

const { Pool } = pg;

type DriverKind = "sqlite" | "postgres";

let driver: DriverKind = "sqlite";
let sqliteDb: SqlJsDatabase | null = null;
let sqlitePath = "";
let pgPool: pg.Pool | null = null;

function isPostgresUrl(url: string): boolean {
  return (
    url.startsWith("postgres://") ||
    url.startsWith("postgresql://") ||
    url.startsWith("postgresql+psycopg://")
  );
}

function normalizePgUrl(url: string): string {
  if (url.startsWith("postgresql+psycopg://")) {
    return "postgresql://" + url.slice("postgresql+psycopg://".length);
  }
  return url;
}

export function normalizeSqlitePath(url: string, platform: string = process.platform): string {
  let resolved = url;
  if (url.startsWith("sqlite://")) {
    const rest = url.slice("sqlite://".length);
    if (rest === ":memory:" || rest === "/:memory:") {
      return ":memory:";
    }
    if (platform === "win32" && /^\/[A-Za-z]:/.test(rest)) {
      resolved = rest.slice(1);
    } else if (rest.startsWith("/./")) {
      resolved = rest.slice(1);
    } else {
      resolved = rest;
    }
  }
  if (resolved !== ":memory:" && IS_SERVERLESS && !path.isAbsolute(resolved)) {
    return path.join(os.tmpdir(), resolved);
  }
  return resolved;
}

function toPgParams(sql: string): string {
  let idx = 0;
  return sql.replace(/\?/g, () => `$${++idx}`);
}

function sanitizeParam(val: unknown): string | number | Uint8Array | null {
  if (val === undefined || val === null) return null;
  if (typeof val === "boolean") return val ? 1 : 0;
  if (typeof val === "number" || typeof val === "string") return val;
  if (val instanceof Uint8Array) return val;
  if (val instanceof Date) return val.toISOString();
  return JSON.stringify(val);
}

function persistSqlite(): void {
  if (!sqliteDb || !sqlitePath || sqlitePath === ":memory:") return;
  try {
    const dir = path.dirname(sqlitePath);
    fs.mkdirSync(dir, { recursive: true });
    const data = sqliteDb.export();
    fs.writeFileSync(sqlitePath, Buffer.from(data));
  } catch (err: any) {
    if (IS_SERVERLESS) {
      console.warn("[ElectroDesk SQLite Persist Warning]", err?.message || err);
      return;
    }
    throw err;
  }
}

export async function initDatabaseConnection(): Promise<DriverKind> {
  const cfg = getConfig();
  if (isPostgresUrl(cfg.databaseUrl)) {
    driver = "postgres";
    if (!pgPool) {
      pgPool = new Pool({
        connectionString: normalizePgUrl(cfg.databaseUrl),
        max: 10,
      });
    }
    return driver;
  }

  driver = "sqlite";
  if (!sqliteDb) {
    sqlitePath = normalizeSqlitePath(cfg.databaseUrl);
    const wasmPath = require.resolve("sql.js/dist/sql-wasm.wasm");
    const SQL = await initSqlJs({ locateFile: () => wasmPath });
    if (sqlitePath !== ":memory:" && fs.existsSync(sqlitePath)) {
      const fileBuf = fs.readFileSync(sqlitePath);
      sqliteDb = new SQL.Database(fileBuf);
    } else {
      sqliteDb = new SQL.Database();
    }
    sqliteDb.run("PRAGMA foreign_keys = ON;");
  }
  return driver;
}

export function getDbDriver(): DriverKind {
  return driver;
}

export async function disposeDatabase(): Promise<void> {
  if (sqliteDb) {
    persistSqlite();
    sqliteDb.close();
    sqliteDb = null;
  }
  if (pgPool) {
    await pgPool.end();
    pgPool = null;
  }
}

export async function query<T = Record<string, any>>(
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  if (driver === "postgres" && pgPool) {
    const res = await pgPool.query(toPgParams(sql), params.map(sanitizeParam));
    return res.rows as T[];
  }
  if (!sqliteDb) {
    await initDatabaseConnection();
  }
  const stmt = sqliteDb!.prepare(sql);
  stmt.bind(params.map(sanitizeParam));
  const rows: T[] = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject() as T);
  }
  stmt.free();
  return rows;
}

export async function queryOne<T = Record<string, any>>(
  sql: string,
  params: unknown[] = []
): Promise<T | null> {
  const rows = await query<T>(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

export async function execute(
  sql: string,
  params: unknown[] = []
): Promise<void> {
  if (driver === "postgres" && pgPool) {
    await pgPool.query(toPgParams(sql), params.map(sanitizeParam));
    return;
  }
  if (!sqliteDb) {
    await initDatabaseConnection();
  }
  sqliteDb!.run(sql, params.map(sanitizeParam));
  persistSqlite();
}

export async function insert(
  sql: string,
  params: unknown[] = []
): Promise<number> {
  if (driver === "postgres" && pgPool) {
    const hasReturning = /\bRETURNING\b/i.test(sql);
    const finalSql = hasReturning ? sql : `${sql.trim().replace(/;$/, "")} RETURNING id`;
    const res = await pgPool.query(toPgParams(finalSql), params.map(sanitizeParam));
    return Number(res.rows[0]?.id ?? 0);
  }
  if (!sqliteDb) {
    await initDatabaseConnection();
  }
  sqliteDb!.run(sql, params.map(sanitizeParam));
  const res = sqliteDb!.exec("SELECT last_insert_rowid() AS id");
  persistSqlite();
  return Number(res[0]?.values?.[0]?.[0] ?? 0);
}

export async function batchInsert(
  sql: string,
  rowsParams: unknown[][]
): Promise<void> {
  if (!rowsParams.length) return;
  if (driver === "postgres" && pgPool) {
    const client = await pgPool.connect();
    try {
      const pgSql = toPgParams(sql);
      await client.query("BEGIN");
      for (const params of rowsParams) {
        await client.query(pgSql, params.map(sanitizeParam));
      }
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      client.release();
    }
    return;
  }
  if (!sqliteDb) {
    await initDatabaseConnection();
  }
  sqliteDb!.run("BEGIN TRANSACTION");
  try {
    for (const params of rowsParams) {
      sqliteDb!.run(sql, params.map(sanitizeParam));
    }
    sqliteDb!.run("COMMIT");
  } catch (err) {
    sqliteDb!.run("ROLLBACK");
    throw err;
  }
  persistSqlite();
}

export function parseJsonField<T>(val: unknown, fallback: T): T {
  if (val === null || val === undefined || val === "") return fallback;
  if (typeof val === "string") {
    try {
      return JSON.parse(val) as T;
    } catch {
      return fallback;
    }
  }
  return val as T;
}

export async function createSchema(): Promise<void> {
  await initDatabaseConnection();
  const isPg = driver === "postgres";
  const PK = isPg
    ? "SERIAL PRIMARY KEY"
    : "INTEGER PRIMARY KEY AUTOINCREMENT";
  const TEXT = "TEXT";
  const INT = "INTEGER";
  const REAL = isPg ? "DOUBLE PRECISION" : "REAL";

  const ddlStatements = [
    `CREATE TABLE IF NOT EXISTS users (
      id ${PK},
      email VARCHAR(255) UNIQUE NOT NULL,
      full_name VARCHAR(255) NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      role VARCHAR(50) NOT NULL DEFAULT 'engineer',
      is_active ${INT} NOT NULL DEFAULT 1,
      created_at ${TEXT} NOT NULL,
      updated_at ${TEXT} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS user_settings (
      id ${PK},
      user_id ${INT} UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      theme VARCHAR(20) NOT NULL DEFAULT 'dark',
      unit_system VARCHAR(20) NOT NULL DEFAULT 'SI',
      default_currency VARCHAR(10) NOT NULL DEFAULT 'INR',
      llm_provider VARCHAR(50) NOT NULL DEFAULT 'auto',
      llm_model VARCHAR(100) NOT NULL DEFAULT '',
      llm_api_key_enc ${TEXT} NOT NULL DEFAULT '',
      mouser_api_key_enc ${TEXT} NOT NULL DEFAULT '',
      digikey_client_id_enc ${TEXT} NOT NULL DEFAULT '',
      digikey_client_secret_enc ${TEXT} NOT NULL DEFAULT '',
      preferred_distributors ${TEXT} NOT NULL DEFAULT '[]',
      updated_at ${TEXT} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS projects (
      id ${PK},
      user_id ${INT} NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name VARCHAR(255) NOT NULL,
      description ${TEXT} NOT NULL DEFAULT '',
      category VARCHAR(100) NOT NULL DEFAULT 'Embedded Systems',
      status VARCHAR(30) NOT NULL DEFAULT 'active',
      pcb_notes ${TEXT} NOT NULL DEFAULT '',
      created_at ${TEXT} NOT NULL,
      updated_at ${TEXT} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS manufacturers (
      id ${PK},
      name VARCHAR(255) UNIQUE NOT NULL,
      website VARCHAR(500) NOT NULL DEFAULT '',
      country VARCHAR(100) NOT NULL DEFAULT '',
      support_url VARCHAR(500) NOT NULL DEFAULT '',
      created_at ${TEXT} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS components (
      id ${PK},
      part_number VARCHAR(150) UNIQUE NOT NULL,
      manufacturer_id ${INT} REFERENCES manufacturers(id) ON DELETE SET NULL,
      manufacturer_name VARCHAR(255) NOT NULL,
      name VARCHAR(255) NOT NULL,
      category VARCHAR(100) NOT NULL,
      package VARCHAR(100) NOT NULL DEFAULT '',
      description ${TEXT} NOT NULL DEFAULT '',
      datasheet_url VARCHAR(500) NOT NULL DEFAULT '',
      lifecycle_status VARCHAR(50) NOT NULL DEFAULT 'Unknown',
      is_verified_catalog ${INT} NOT NULL DEFAULT 1,
      specs ${TEXT} NOT NULL DEFAULT '{}',
      pinout ${TEXT} NOT NULL DEFAULT '[]',
      source_name VARCHAR(255) NOT NULL DEFAULT 'Manufacturer Datasheet Reference',
      last_verified_at ${TEXT} NOT NULL,
      created_at ${TEXT} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS project_components (
      id ${PK},
      project_id ${INT} NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      user_id ${INT} NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      component_id ${INT} REFERENCES components(id) ON DELETE SET NULL,
      part_number VARCHAR(150) NOT NULL,
      manufacturer VARCHAR(255) NOT NULL DEFAULT '',
      reference_designator VARCHAR(100) NOT NULL DEFAULT '',
      quantity ${INT} NOT NULL DEFAULT 1,
      package VARCHAR(100) NOT NULL DEFAULT '',
      notes ${TEXT} NOT NULL DEFAULT '',
      created_at ${TEXT} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS saved_components (
      id ${PK},
      user_id ${INT} NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      component_id ${INT} REFERENCES components(id) ON DELETE SET NULL,
      part_number VARCHAR(150) NOT NULL,
      manufacturer VARCHAR(255) NOT NULL DEFAULT '',
      category VARCHAR(100) NOT NULL DEFAULT '',
      package VARCHAR(100) NOT NULL DEFAULT '',
      datasheet_url VARCHAR(500) NOT NULL DEFAULT '',
      specs ${TEXT} NOT NULL DEFAULT '{}',
      notes ${TEXT} NOT NULL DEFAULT '',
      created_at ${TEXT} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS datasheets (
      id ${PK},
      user_id ${INT} NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      project_id ${INT} REFERENCES projects(id) ON DELETE SET NULL,
      filename VARCHAR(255) NOT NULL,
      original_filename VARCHAR(255) NOT NULL,
      file_path VARCHAR(500) NOT NULL,
      file_size ${INT} NOT NULL DEFAULT 0,
      sha256 VARCHAR(64) NOT NULL,
      page_count ${INT} NOT NULL DEFAULT 0,
      extraction_method VARCHAR(50) NOT NULL DEFAULT 'pending',
      ocr_status VARCHAR(50) NOT NULL DEFAULT 'pending',
      status VARCHAR(30) NOT NULL DEFAULT 'processing',
      error_message ${TEXT} NOT NULL DEFAULT '',
      component_name VARCHAR(255) NOT NULL DEFAULT '',
      manufacturer VARCHAR(255) NOT NULL DEFAULT '',
      part_number VARCHAR(150) NOT NULL DEFAULT '',
      category VARCHAR(100) NOT NULL DEFAULT 'General IC',
      package VARCHAR(100) NOT NULL DEFAULT '',
      summary_json ${TEXT} NOT NULL DEFAULT '{}',
      created_at ${TEXT} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS datasheet_extracts (
      id ${PK},
      datasheet_id ${INT} NOT NULL REFERENCES datasheets(id) ON DELETE CASCADE,
      page_number ${INT} NOT NULL,
      chunk_index ${INT} NOT NULL,
      section_title VARCHAR(255) NOT NULL DEFAULT '',
      content ${TEXT} NOT NULL,
      tokens_json ${TEXT} NOT NULL DEFAULT '{}',
      embedding_json ${TEXT},
      created_at ${TEXT} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS calculations (
      id ${PK},
      user_id ${INT} REFERENCES users(id) ON DELETE CASCADE,
      calc_type VARCHAR(100) NOT NULL,
      category VARCHAR(100) NOT NULL,
      title VARCHAR(255) NOT NULL,
      inputs_json ${TEXT} NOT NULL DEFAULT '{}',
      outputs_json ${TEXT} NOT NULL DEFAULT '{}',
      formula ${TEXT} NOT NULL DEFAULT '',
      steps_json ${TEXT} NOT NULL DEFAULT '[]',
      explanation ${TEXT} NOT NULL DEFAULT '',
      created_at ${TEXT} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS saved_calculations (
      id ${PK},
      user_id ${INT} NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      project_id ${INT} REFERENCES projects(id) ON DELETE SET NULL,
      calculation_id ${INT} NOT NULL REFERENCES calculations(id) ON DELETE CASCADE,
      label VARCHAR(255) NOT NULL DEFAULT '',
      notes ${TEXT} NOT NULL DEFAULT '',
      created_at ${TEXT} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS mcu_models (
      id ${PK},
      code VARCHAR(100) UNIQUE NOT NULL,
      name VARCHAR(255) NOT NULL,
      family VARCHAR(100) NOT NULL,
      manufacturer VARCHAR(150) NOT NULL,
      architecture VARCHAR(150) NOT NULL,
      package VARCHAR(100) NOT NULL,
      pin_count ${INT} NOT NULL,
      flash_kb ${INT} NOT NULL,
      sram_kb ${INT} NOT NULL,
      core_voltage VARCHAR(50) NOT NULL,
      io_voltage VARCHAR(50) NOT NULL,
      reference_manual_url VARCHAR(500) NOT NULL DEFAULT '',
      notes ${TEXT} NOT NULL DEFAULT ''
    )`,
    `CREATE TABLE IF NOT EXISTS mcu_pins (
      id ${PK},
      mcu_id ${INT} NOT NULL REFERENCES mcu_models(id) ON DELETE CASCADE,
      pin_number ${INT} NOT NULL,
      pin_name VARCHAR(100) NOT NULL,
      gpio_name VARCHAR(100) NOT NULL DEFAULT '',
      port VARCHAR(50) NOT NULL DEFAULT '',
      default_function VARCHAR(150) NOT NULL DEFAULT 'GPIO',
      direction_capabilities ${TEXT} NOT NULL DEFAULT '["INPUT","OUTPUT"]',
      voltage_tolerance VARCHAR(50) NOT NULL DEFAULT '3.3V',
      max_current_ma ${REAL} NOT NULL DEFAULT 20.0,
      is_strapping ${INT} NOT NULL DEFAULT 0,
      is_reserved ${INT} NOT NULL DEFAULT 0,
      reserved_reason VARCHAR(255) NOT NULL DEFAULT '',
      notes ${TEXT} NOT NULL DEFAULT ''
    )`,
    `CREATE TABLE IF NOT EXISTS peripheral_mappings (
      id ${PK},
      mcu_id ${INT} NOT NULL REFERENCES mcu_models(id) ON DELETE CASCADE,
      pin_id ${INT} NOT NULL REFERENCES mcu_pins(id) ON DELETE CASCADE,
      peripheral_type VARCHAR(50) NOT NULL,
      peripheral_instance VARCHAR(50) NOT NULL,
      signal_name VARCHAR(100) NOT NULL,
      alternate_function VARCHAR(100) NOT NULL DEFAULT '',
      restrictions ${TEXT} NOT NULL DEFAULT ''
    )`,
    `CREATE TABLE IF NOT EXISTS pin_assignments (
      id ${PK},
      user_id ${INT} NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      project_id ${INT} REFERENCES projects(id) ON DELETE SET NULL,
      mcu_id ${INT} NOT NULL REFERENCES mcu_models(id) ON DELETE CASCADE,
      name VARCHAR(255) NOT NULL,
      assignments_json ${TEXT} NOT NULL DEFAULT '[]',
      conflict_summary_json ${TEXT} NOT NULL DEFAULT '{}',
      created_at ${TEXT} NOT NULL,
      updated_at ${TEXT} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS bom_uploads (
      id ${PK},
      user_id ${INT} NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      project_id ${INT} REFERENCES projects(id) ON DELETE SET NULL,
      filename VARCHAR(255) NOT NULL,
      file_type VARCHAR(20) NOT NULL,
      status VARCHAR(30) NOT NULL DEFAULT 'queued',
      progress_pct ${INT} NOT NULL DEFAULT 0,
      total_items ${INT} NOT NULL DEFAULT 0,
      green_count ${INT} NOT NULL DEFAULT 0,
      yellow_count ${INT} NOT NULL DEFAULT 0,
      orange_count ${INT} NOT NULL DEFAULT 0,
      red_count ${INT} NOT NULL DEFAULT 0,
      gray_count ${INT} NOT NULL DEFAULT 0,
      column_mapping_json ${TEXT} NOT NULL DEFAULT '{}',
      error_message ${TEXT} NOT NULL DEFAULT '',
      created_at ${TEXT} NOT NULL,
      completed_at ${TEXT}
    )`,
    `CREATE TABLE IF NOT EXISTS bom_items (
      id ${PK},
      bom_id ${INT} NOT NULL REFERENCES bom_uploads(id) ON DELETE CASCADE,
      row_number ${INT} NOT NULL,
      reference_designator VARCHAR(255) NOT NULL DEFAULT '',
      part_number VARCHAR(150) NOT NULL,
      manufacturer VARCHAR(255) NOT NULL DEFAULT '',
      description ${TEXT} NOT NULL DEFAULT '',
      quantity ${INT} NOT NULL DEFAULT 1,
      package VARCHAR(100) NOT NULL DEFAULT '',
      supplier VARCHAR(150) NOT NULL DEFAULT '',
      lifecycle_status VARCHAR(50) NOT NULL DEFAULT 'Unknown',
      risk_level VARCHAR(20) NOT NULL DEFAULT 'GRAY',
      available_suppliers_json ${TEXT} NOT NULL DEFAULT '[]',
      estimated_lead_time VARCHAR(100) NOT NULL DEFAULT 'Unknown',
      single_source_risk ${INT} NOT NULL DEFAULT 0,
      alternatives_json ${TEXT} NOT NULL DEFAULT '[]',
      datasheet_url VARCHAR(500) NOT NULL DEFAULT '',
      source_links_json ${TEXT} NOT NULL DEFAULT '[]',
      analysis_explanation ${TEXT} NOT NULL DEFAULT '',
      data_source VARCHAR(255) NOT NULL DEFAULT 'Unverified',
      last_checked_at ${TEXT} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS lifecycle_records (
      id ${PK},
      part_number VARCHAR(150) NOT NULL,
      manufacturer VARCHAR(255) NOT NULL DEFAULT '',
      lifecycle_status VARCHAR(50) NOT NULL,
      eol_date VARCHAR(50) NOT NULL DEFAULT '',
      last_buy_date VARCHAR(50) NOT NULL DEFAULT '',
      pcn_notice ${TEXT} NOT NULL DEFAULT '',
      source_name VARCHAR(255) NOT NULL,
      source_url VARCHAR(500) NOT NULL DEFAULT '',
      verified_at ${TEXT} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS supplier_listings (
      id ${PK},
      component_id ${INT} REFERENCES components(id) ON DELETE CASCADE,
      part_number VARCHAR(150) NOT NULL,
      supplier_name VARCHAR(150) NOT NULL,
      region VARCHAR(20) NOT NULL DEFAULT 'IN',
      stock_status VARCHAR(50) NOT NULL DEFAULT 'Unknown availability',
      quantity_available ${INT},
      unit_price ${REAL},
      currency VARCHAR(10) NOT NULL DEFAULT 'INR',
      product_url VARCHAR(500) NOT NULL DEFAULT '',
      is_verified_api ${INT} NOT NULL DEFAULT 0,
      source_note VARCHAR(255) NOT NULL DEFAULT '',
      last_checked_at ${TEXT} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS component_alternatives (
      id ${PK},
      original_part_number VARCHAR(150) NOT NULL,
      alternative_part_number VARCHAR(150) NOT NULL,
      alternative_manufacturer VARCHAR(255) NOT NULL DEFAULT '',
      classification VARCHAR(100) NOT NULL,
      confidence_level VARCHAR(30) NOT NULL DEFAULT 'Medium',
      comparison_json ${TEXT} NOT NULL DEFAULT '{}',
      pin_mapping_json ${TEXT} NOT NULL DEFAULT '[]',
      differences_json ${TEXT} NOT NULL DEFAULT '[]',
      design_considerations ${TEXT} NOT NULL DEFAULT '',
      source_references_json ${TEXT} NOT NULL DEFAULT '[]',
      created_at ${TEXT} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ai_conversations (
      id ${PK},
      user_id ${INT} NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      project_id ${INT} REFERENCES projects(id) ON DELETE SET NULL,
      datasheet_id ${INT} REFERENCES datasheets(id) ON DELETE SET NULL,
      title VARCHAR(255) NOT NULL DEFAULT 'Engineering Consultation',
      context_module VARCHAR(100) NOT NULL DEFAULT 'global',
      created_at ${TEXT} NOT NULL,
      updated_at ${TEXT} NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS ai_conversation_messages (
      id ${PK},
      conversation_id ${INT} NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
      role VARCHAR(20) NOT NULL,
      content ${TEXT} NOT NULL,
      citations_json ${TEXT} NOT NULL DEFAULT '[]',
      calculations_json ${TEXT} NOT NULL DEFAULT '[]',
      warnings_json ${TEXT} NOT NULL DEFAULT '[]',
      created_at ${TEXT} NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS ix_bom_items_bom_risk ON bom_items (bom_id, risk_level)`,
    `CREATE INDEX IF NOT EXISTS ix_datasheet_extracts_ds_page ON datasheet_extracts (datasheet_id, page_number)`,
    `CREATE INDEX IF NOT EXISTS ix_components_part_number ON components (part_number)`,
  ];

  for (const ddl of ddlStatements) {
    await execute(ddl);
  }
}
