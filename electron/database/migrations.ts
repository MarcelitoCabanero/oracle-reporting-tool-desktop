import { app } from 'electron'
import sql from 'mssql'
import fs from 'node:fs/promises'
import path from 'node:path'

export type MigrationTarget = 'checkpostingdb' | 'oracledb'

const migrationRuns = new WeakMap<sql.ConnectionPool, Map<MigrationTarget, Promise<void>>>()

function migrationDirectory(target: MigrationTarget): string {
  const root = app.isPackaged
    ? path.join(process.resourcesPath, 'database-migrations')
    : path.join(app.getAppPath(), 'database-migrations')

  return path.join(root, target)
}

export function runDatabaseMigrations(
  pool: sql.ConnectionPool,
  target: MigrationTarget,
): Promise<void> {
  let targetRuns = migrationRuns.get(pool)
  if (!targetRuns) {
    targetRuns = new Map()
    migrationRuns.set(pool, targetRuns)
  }

  const running = targetRuns.get(target)
  if (running) return running

  const migration = runMigrations(pool, target).catch((error) => {
    targetRuns?.delete(target)
    throw error
  })
  targetRuns.set(target, migration)
  return migration
}

async function runMigrations(
  pool: sql.ConnectionPool,
  target: MigrationTarget,
): Promise<void> {
  const directory = migrationDirectory(target)
  let directoryEntries: string[]
  try {
    directoryEntries = await fs.readdir(directory)
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT') {
      directoryEntries = []
    } else {
      throw error
    }
  }
  const files = directoryEntries
    .filter((file) => /^\d+_.+\.sql$/i.test(file))
    .sort((left, right) => left.localeCompare(right, undefined, { numeric: true }))

  await pool.request().query(`
    IF OBJECT_ID(N'dbo.app_schema_migrations', N'U') IS NULL
    BEGIN
      CREATE TABLE dbo.app_schema_migrations (
        migration_name NVARCHAR(255) NOT NULL CONSTRAINT PK_app_schema_migrations PRIMARY KEY,
        applied_at DATETIME2(7) NOT NULL CONSTRAINT DF_app_schema_migrations_applied_at DEFAULT (SYSUTCDATETIME())
      );
    END;
  `)

  for (const file of files) {
    const transaction = new sql.Transaction(pool)
    await transaction.begin()
    try {
      await new sql.Request(transaction)
        .input('resource', sql.NVarChar(255), `database-migrations/${target}/${file}`)
        .query(`EXEC sys.sp_getapplock @Resource=@resource, @LockMode='Exclusive', @LockOwner='Transaction';`)

      const applied = await new sql.Request(transaction)
        .input('migrationName', sql.NVarChar(255), file)
        .query(`SELECT 1 AS applied FROM dbo.app_schema_migrations WHERE migration_name=@migrationName;`)

      if (applied.recordset.length) {
        await transaction.commit()
        continue
      }

      const contents = await fs.readFile(path.join(directory, file), 'utf8')
      if (/^\s*GO\s*$/im.test(contents)) {
        throw new Error(`${file} contains GO. Remove GO batch separators from migration files.`)
      }

      await new sql.Request(transaction).query(contents)
      await new sql.Request(transaction)
        .input('migrationName', sql.NVarChar(255), file)
        .query(`INSERT INTO dbo.app_schema_migrations (migration_name) VALUES (@migrationName);`)
      await transaction.commit()
      console.info(`Applied ${target} database migration: ${file}`)
    } catch (error) {
      await transaction.rollback().catch(() => undefined)
      throw error
    }
  }
}
