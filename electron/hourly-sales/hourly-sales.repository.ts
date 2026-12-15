import sql from 'mssql'
import { randomUUID } from 'node:crypto'

import {
  getLocalDbPool,
} from '../database/localdb.js'
import { getHourlyDbPool } from '../database/hourlydb.js'
import { getDatabaseSqlConfig } from '../settings/settings.service.js'
import { runDatabaseMigrations, type MigrationTarget } from '../database/migrations.js'

import type {
  CreateHourlyEntriesInput,
  DeleteHourlyRecordInput,
  HourlyDailyReportInput,
  HourlyRecord,
  HourlyRecordsInput,
  HourlyReportSourceRow,
  HourlyReportSources,
  HourlySalesSourceRow,
  UpdateHourlyRecordInput,
} from './hourly-sales.types.js'

export async function insertHourlyEntries(
  input: CreateHourlyEntriesInput,
): Promise<string | null> {
  const pool = await getLocalDbPool()
  await ensureTable(pool, 'checkpostingdb')
  const transaction = new sql.Transaction(pool)
  const syncIds: string[] = []

  await transaction.begin()

  try {
    for (const row of input.rows) {
      const syncId = randomUUID()
      syncIds.push(syncId)

      await new sql.Request(transaction)
        .input('category', sql.VarChar(10), input.kind)
        .input('timeValue', sql.VarChar(50), row.time)
        .input('entryDate', sql.Date, row.entryDate)
        .input('shellQty', sql.Int, row.shellQty ?? 0)
        .input('ringQty', sql.Int, row.ringQty ?? 0)
        .input('jpopsQty', sql.Int, row.jpopsQty ?? 0)
        .input('remarks', sql.VarChar(50), row.remarks)
        .input('locationName', sql.VarChar(50), input.locationName)
        .input('businessDate', sql.Date, input.businessDate)
        .input('syncId', sql.UniqueIdentifier, syncId)
        .query(`
          INSERT INTO dbo.dts_hourly_entry
          (
            category,
            time_value,
            entry_date,
            shell_qty,
            ring_qty,
            jpops_qty,
            Remarks,
            locationname,
            businessdate,
            created_at,
            sync_id,
            headq_synced_at,
            headq_sync_error
          )
          VALUES
          (
            @category,
            @timeValue,
            @entryDate,
            @shellQty,
            @ringQty,
            @jpopsQty,
            @remarks,
            @locationName,
            @businessDate,
            DATEADD(HOUR, 8, SYSUTCDATETIME()),
            @syncId,
            NULL,
            NULL
          );
        `)
    }

    await transaction.commit()
  } catch (error) {
    await transaction.rollback()
    throw error
  }

  return syncEntriesImmediately(
    pool,
    syncIds,
    'Hourly entries were saved on the POS, but OracleDB sync failed.',
  )
}

async function syncEntriesImmediately(
  localPool: sql.ConnectionPool,
  syncIds: string[],
  logMessage: string,
): Promise<string | null> {
  try {
    const pendingCount = await syncPendingHourlyEntries(syncIds)
    if (pendingCount === 0) return null

    const syncIdParameters = syncIds.map((syncId, index) => `@syncId${index}`)
    const errorRequest = localPool.request()
    syncIds.forEach((syncId, index) => {
      errorRequest.input(`syncId${index}`, sql.UniqueIdentifier, syncId)
    })
    const syncError = await errorRequest.query<{ headqSyncError: string | null }>(`
      SELECT TOP (1) headq_sync_error AS headqSyncError
      FROM dbo.dts_hourly_entry
      WHERE sync_id IN (${syncIdParameters.join(', ')})
        AND headq_synced_at IS NULL
      ORDER BY entry_id
    `)

    return syncError.recordset[0]?.headqSyncError ||
      `${pendingCount} ${pendingCount === 1 ? 'entry remains' : 'entries remain'} pending.`
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.error(logMessage, error)

    return message
  }
}

interface PendingHourlyEntry {
  id: number
  syncId: string
  kind: 'produce' | 'waste' | 'transfers'
  timeValue: string
  entryDate: Date
  shellQty: number
  ringQty: number
  jpopsQty: number
  remarks: string
  locationName: string
  businessDate: Date
  createdAt: Date
}

const hourlyEntrySchema = `
  IF OBJECT_ID(N'dbo.dts_hourly_entry', N'U') IS NULL
  BEGIN
    CREATE TABLE dbo.dts_hourly_entry (
      entry_id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_dts_hourly_entry PRIMARY KEY,
      category VARCHAR(10) NOT NULL
        CONSTRAINT CK_dts_hourly_entry_category CHECK (category IN ('produce', 'waste', 'transfers')),
      time_value VARCHAR(50) NOT NULL,
      entry_date DATE NOT NULL,
      shell_qty INT NOT NULL,
      ring_qty INT NOT NULL,
      jpops_qty INT NOT NULL,
      Remarks VARCHAR(50) NULL,
      locationname VARCHAR(50) NULL,
      businessdate DATE NOT NULL,
      created_at DATETIME2(7) NULL,
      sync_id UNIQUEIDENTIFIER NULL CONSTRAINT DF_dts_hourly_entry_sync_id DEFAULT (NEWID()),
      source_entry_id INT NULL,
      source_device_id UNIQUEIDENTIFIER NULL,
      headq_synced_at DATETIME2(7) NULL,
      headq_sync_error NVARCHAR(1000) NULL,
      CONSTRAINT UQ_dts_hourly_entry_location_time_category
        UNIQUE (locationname, time_value, entry_date, Remarks, category)
    );
  END;
  IF COL_LENGTH(N'dbo.dts_hourly_entry', N'sync_id') IS NULL
    ALTER TABLE dbo.dts_hourly_entry ADD sync_id UNIQUEIDENTIFIER NULL;
  IF COL_LENGTH(N'dbo.dts_hourly_entry', N'source_entry_id') IS NULL
    ALTER TABLE dbo.dts_hourly_entry ADD source_entry_id INT NULL;
  IF COL_LENGTH(N'dbo.dts_hourly_entry', N'source_device_id') IS NULL
    ALTER TABLE dbo.dts_hourly_entry ADD source_device_id UNIQUEIDENTIFIER NULL;
  IF COL_LENGTH(N'dbo.dts_hourly_entry', N'headq_synced_at') IS NULL
    ALTER TABLE dbo.dts_hourly_entry ADD headq_synced_at DATETIME2(7) NULL;
  IF COL_LENGTH(N'dbo.dts_hourly_entry', N'headq_sync_error') IS NULL
    ALTER TABLE dbo.dts_hourly_entry ADD headq_sync_error NVARCHAR(1000) NULL;
  IF NOT EXISTS (
    SELECT 1 FROM sys.default_constraints AS defaults
    INNER JOIN sys.columns AS columns
      ON columns.object_id = defaults.parent_object_id
      AND columns.column_id = defaults.parent_column_id
    WHERE defaults.parent_object_id = OBJECT_ID(N'dbo.dts_hourly_entry')
      AND columns.name = N'sync_id'
  )
    ALTER TABLE dbo.dts_hourly_entry
      ADD CONSTRAINT DF_dts_hourly_entry_sync_id DEFAULT (NEWID()) FOR sync_id;
  IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.dts_hourly_entry')
      AND name = N'UX_dts_hourly_entry_sync_id'
  )
    CREATE UNIQUE INDEX UX_dts_hourly_entry_sync_id
      ON dbo.dts_hourly_entry(sync_id) WHERE sync_id IS NOT NULL;
  IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.dts_hourly_entry')
      AND name = N'UX_dts_hourly_entry_source_entry'
  )
    CREATE UNIQUE INDEX UX_dts_hourly_entry_source_entry
      ON dbo.dts_hourly_entry(source_device_id, source_entry_id)
      WHERE source_entry_id IS NOT NULL;
  IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.dts_hourly_entry')
      AND name = N'UQ_dts_hourly_entry_location_time_category'
  )
    CREATE UNIQUE INDEX UQ_dts_hourly_entry_location_time_category
      ON dbo.dts_hourly_entry(locationname, time_value, entry_date, Remarks, category);
  UPDATE dbo.dts_hourly_entry SET sync_id = NEWID() WHERE sync_id IS NULL;
`

async function ensureTable(pool: sql.ConnectionPool, target: MigrationTarget): Promise<void> {
  await runDatabaseMigrations(pool, target)
  await pool.request().query(hourlyEntrySchema)
}

async function ensureLocalSyncSourceId(pool: sql.ConnectionPool): Promise<string> {
  await pool.request().query(`
    IF OBJECT_ID(N'dbo.dts_sync_source', N'U') IS NULL
    BEGIN
      CREATE TABLE dbo.dts_sync_source (
        singleton_id TINYINT NOT NULL CONSTRAINT PK_dts_sync_source PRIMARY KEY
          CONSTRAINT CK_dts_sync_source_singleton CHECK (singleton_id = 1),
        source_device_id UNIQUEIDENTIFIER NOT NULL
      );
    END;
    IF NOT EXISTS (SELECT 1 FROM dbo.dts_sync_source WHERE singleton_id = 1)
      INSERT INTO dbo.dts_sync_source(singleton_id, source_device_id) VALUES (1, NEWID());
  `)
  const result = await pool.request().query<{ sourceDeviceId: string }>(`
    SELECT CONVERT(VARCHAR(36), source_device_id) AS sourceDeviceId
    FROM dbo.dts_sync_source WHERE singleton_id = 1
  `)
  const sourceDeviceId = result.recordset[0]?.sourceDeviceId
  if (!sourceDeviceId) throw new Error('The local database has no sync source ID.')
  return sourceDeviceId
}

export async function getLocalSyncDeviceId(): Promise<string> {
  return ensureLocalSyncSourceId(await getLocalDbPool())
}

const hourlyEntryDeletionOutboxSchema = `
  IF OBJECT_ID(N'dbo.dts_hourly_entry_deletion_outbox', N'U') IS NULL
  BEGIN
    CREATE TABLE dbo.dts_hourly_entry_deletion_outbox (
      sync_id UNIQUEIDENTIFIER NOT NULL
        CONSTRAINT PK_dts_hourly_entry_deletion_outbox PRIMARY KEY,
      created_at DATETIME2(7) NOT NULL
        CONSTRAINT DF_dts_hourly_entry_deletion_outbox_created_at DEFAULT (SYSUTCDATETIME())
    );
  END;
`

async function ensureDeletionOutbox(pool: sql.ConnectionPool): Promise<void> {
  await pool.request().query(hourlyEntryDeletionOutboxSchema)
}

let syncingEntries: Promise<number> | null = null
let hourlyReadyTarget: string | null = null

export function syncPendingHourlyEntries(syncIds?: string[]): Promise<number> {
  if (syncingEntries) {
    const currentSync = syncingEntries
    return syncIds
      ? currentSync.then(() => syncPendingHourlyEntries(syncIds))
      : currentSync
  }

  const currentSync = syncPendingHourlyEntriesOnce(syncIds).finally(() => {
    if (syncingEntries === currentSync) {
      syncingEntries = null
    }
  })
  syncingEntries = currentSync

  return currentSync
}

async function syncPendingHourlyEntriesOnce(syncIds?: string[]): Promise<number> {
  const localPool = await getLocalDbPool()
  await ensureTable(localPool, 'checkpostingdb')
  const sourceDeviceId = await ensureLocalSyncSourceId(localPool)
  const hourlyPool = await ensureHourlyTable()
  await syncPendingHourlyEntryDeletions(localPool, hourlyPool)

  const pendingRequest = localPool.request()
  const syncIdParameters = syncIds?.map((syncId, index) => {
    const parameter = `syncId${index}`
    pendingRequest.input(parameter, sql.UniqueIdentifier, syncId)
    return `@${parameter}`
  }) ?? []
  const syncIdPredicate = syncIdParameters.length > 0
    ? ` AND sync_id IN (${syncIdParameters.join(', ')})`
    : ''
  const pendingLimit = syncIdParameters.length > 0 ? '' : 'TOP (100) '
  const pendingResult = await pendingRequest.query<PendingHourlyEntry>(`
    SELECT ${pendingLimit}*
    FROM
    (
      SELECT
        entry_id AS id,
        CONVERT(VARCHAR(36), sync_id) AS syncId,
        category AS kind,
        time_value AS timeValue,
        entry_date AS entryDate,
        shell_qty AS shellQty,
        ring_qty AS ringQty,
        jpops_qty AS jpopsQty,
        Remarks AS remarks,
        locationname AS locationName,
        businessdate AS businessDate,
        created_at AS createdAt
      FROM dbo.dts_hourly_entry
      WHERE sync_id IS NOT NULL AND headq_synced_at IS NULL${syncIdPredicate}
    ) AS pending
    ORDER BY createdAt, syncId
  `)

  if (pendingResult.recordset.length === 0) {
    return 0
  }

  for (const entry of pendingResult.recordset) {
    try {
      const syncResult = await hourlyPool
        .request()
        .input('syncId', sql.UniqueIdentifier, entry.syncId)
        .input('sourceDeviceId', sql.UniqueIdentifier, sourceDeviceId)
        .input('entryId', sql.Int, entry.id)
        .input('category', sql.VarChar(10), entry.kind)
        .input('timeValue', sql.VarChar(50), entry.timeValue)
        .input('entryDate', sql.Date, entry.entryDate)
        .input('shellQty', sql.Int, entry.shellQty)
        .input('ringQty', sql.Int, entry.ringQty)
        .input('jpopsQty', sql.Int, entry.jpopsQty)
        .input('remarks', sql.VarChar(50), entry.remarks)
        .input('locationName', sql.VarChar(50), entry.locationName)
        .input('businessDate', sql.Date, entry.businessDate)
        .input('sourceCreatedAt', sql.DateTime2, entry.createdAt)
        .query<{ effectiveSyncId: string }>(`
          DECLARE @effectiveSyncId UNIQUEIDENTIFIER = @syncId;
          DECLARE @existingEntryId INT;
          DECLARE @existingSyncId UNIQUEIDENTIFIER;

          SELECT @existingEntryId = entry_id, @existingSyncId = sync_id
          FROM dbo.dts_hourly_entry WITH (UPDLOCK, HOLDLOCK)
          WHERE source_device_id = @sourceDeviceId AND source_entry_id = @entryId;

          IF @existingEntryId IS NOT NULL
          BEGIN
            SET @effectiveSyncId = COALESCE(@existingSyncId, @syncId);
            WHILE @existingSyncId IS NULL AND EXISTS (
              SELECT 1 FROM dbo.dts_hourly_entry WITH (UPDLOCK, HOLDLOCK)
              WHERE sync_id = @effectiveSyncId AND entry_id <> @existingEntryId
            )
              SET @effectiveSyncId = NEWID();

            UPDATE dbo.dts_hourly_entry
            SET
              category = @category,
              time_value = @timeValue,
              entry_date = @entryDate,
              shell_qty = @shellQty,
              ring_qty = @ringQty,
              jpops_qty = @jpopsQty,
              Remarks = @remarks,
              locationname = @locationName,
              businessdate = @businessDate,
              created_at = @sourceCreatedAt,
              headq_synced_at = DATEADD(HOUR, 8, SYSUTCDATETIME()),
              headq_sync_error = NULL,
              sync_id = @effectiveSyncId
            WHERE entry_id = @existingEntryId;
          END
          ELSE
          BEGIN
            WHILE EXISTS (
              SELECT 1 FROM dbo.dts_hourly_entry WITH (UPDLOCK, HOLDLOCK)
              WHERE sync_id = @effectiveSyncId
            )
              SET @effectiveSyncId = NEWID();

            INSERT INTO dbo.dts_hourly_entry
            (
              category,
              time_value,
              entry_date,
              shell_qty,
              ring_qty,
              jpops_qty,
              Remarks,
              locationname,
              businessdate,
              created_at,
              sync_id,
              source_device_id,
              source_entry_id,
              headq_synced_at,
              headq_sync_error
            )
            VALUES
            (
              @category,
              @timeValue,
              @entryDate,
              @shellQty,
              @ringQty,
              @jpopsQty,
              @remarks,
              @locationName,
              @businessDate,
              @sourceCreatedAt,
              @effectiveSyncId,
              @sourceDeviceId,
              @entryId,
              DATEADD(HOUR, 8, SYSUTCDATETIME()),
              NULL
            );
          END

          SELECT CONVERT(VARCHAR(36), @effectiveSyncId) AS effectiveSyncId;
        `)

      await localPool
        .request()
        .input('id', sql.Int, entry.id)
        .input('syncId', sql.UniqueIdentifier, entry.syncId)
        .input('effectiveSyncId', sql.UniqueIdentifier, syncResult.recordset[0]?.effectiveSyncId)
        .query(`
          UPDATE dbo.dts_hourly_entry
          SET sync_id = @effectiveSyncId,
              headq_synced_at = DATEADD(HOUR, 8, SYSUTCDATETIME()),
              headq_sync_error = NULL
          WHERE entry_id = @id
            AND sync_id = @syncId
            AND headq_synced_at IS NULL
        `)
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error)
      await localPool
        .request()
        .input('id', sql.Int, entry.id)
        .input('syncId', sql.UniqueIdentifier, entry.syncId)
        .input('lastError', sql.NVarChar(1000), errorMessage.slice(0, 1000))
        .query(`
          UPDATE dbo.dts_hourly_entry
          SET headq_sync_error = @lastError
          WHERE entry_id = @id
            AND sync_id = @syncId
            AND headq_synced_at IS NULL
        `)
      console.error(`Unable to sync hourly ${entry.kind} entry ${entry.syncId} to OracleDB.`, error)
    }
  }

  const remainingRequest = localPool.request()
  const remainingSyncIdParameters = syncIds?.map((syncId, index) => {
    const parameter = `syncId${index}`
    remainingRequest.input(parameter, sql.UniqueIdentifier, syncId)
    return `@${parameter}`
  }) ?? []
  const remainingSyncIdPredicate = remainingSyncIdParameters.length > 0
    ? ` AND sync_id IN (${remainingSyncIdParameters.join(', ')})`
    : ''
  const remainingResult = await remainingRequest.query<{ pendingCount: number }>(`
    SELECT COUNT(*) AS pendingCount
    FROM dbo.dts_hourly_entry
    WHERE sync_id IS NOT NULL AND headq_synced_at IS NULL${remainingSyncIdPredicate}
  `)

  return Number(remainingResult.recordset[0]?.pendingCount ?? 0)
}

async function syncPendingHourlyEntryDeletions(
  localPool: sql.ConnectionPool,
  hourlyPool: sql.ConnectionPool,
): Promise<void> {
  await ensureDeletionOutbox(localPool)
  const result = await localPool.request().query<{ syncId: string }>(`
    SELECT CONVERT(VARCHAR(36), sync_id) AS syncId
    FROM dbo.dts_hourly_entry_deletion_outbox
    ORDER BY created_at, sync_id
  `)

  for (const { syncId } of result.recordset) {
    try {
      await hourlyPool.request()
        .input('syncId', sql.UniqueIdentifier, syncId)
        .query('DELETE FROM dbo.dts_hourly_entry WHERE sync_id = @syncId')
      await localPool.request()
        .input('syncId', sql.UniqueIdentifier, syncId)
        .query('DELETE FROM dbo.dts_hourly_entry_deletion_outbox WHERE sync_id = @syncId')
    } catch (error) {
      console.error(`Unable to sync hourly record deletion ${syncId} to OracleDB.`, error)
    }
  }
}

async function ensureHourlyTable(): Promise<sql.ConnectionPool> {
  const config = await getDatabaseSqlConfig('hourly')
  const target = `${config.server}/${config.database}`
  const pool = await getHourlyDbPool()
  if (hourlyReadyTarget !== target) {
    await ensureTable(pool, 'oracledb')
    await pool.request().query(`UPDATE dbo.dts_hourly_entry
      SET headq_synced_at=DATEADD(HOUR,8,SYSUTCDATETIME())
      WHERE sync_id IS NOT NULL AND headq_synced_at IS NULL`)
    hourlyReadyTarget = target
  }
  return pool
}

export async function loadHourlyRecords(
  input: HourlyRecordsInput,
): Promise<HourlyRecord[]> {
  const pool = await getLocalDbPool()
  const result = await pool
    .request()
    .input('startDate', sql.Date, input.startDate)
    .input('endDate', sql.Date, input.endDate)
    .input('locationName', sql.VarChar(50), input.locationName)
    .query(`
      SELECT
        entry_id AS id,
        category AS kind,
        CONVERT(char(10), entry_date, 23) AS entryDate,
        LTRIM(RTRIM(time_value)) AS time,
        ISNULL(shell_qty, 0) AS shellQty,
        ISNULL(ring_qty, 0) AS ringQty,
        ISNULL(jpops_qty, 0) AS jpopsQty,
        LTRIM(RTRIM(Remarks)) AS remarks
      FROM dbo.dts_hourly_entry
      WHERE entry_date >= @startDate
        AND entry_date < DATEADD(day, 1, @endDate)
        AND locationname = @locationName
      ORDER BY entry_date DESC, time_value
    `)

  return result.recordset.map((row): HourlyRecord => ({
    id: Number(row.id),
    kind: row.kind === 'waste' ? 'waste' : row.kind === 'transfers' ? 'transfers' : 'produce',
    entryDate: String(row.entryDate ?? ''),
    time: String(row.time ?? ''),
    shellQty: Number(row.shellQty ?? 0),
    ringQty: Number(row.ringQty ?? 0),
    jpopsQty: Number(row.jpopsQty ?? 0),
    remarks: String(row.remarks ?? ''),
  })).sort((left, right) =>
    right.entryDate.localeCompare(left.entryDate) ||
    left.time.localeCompare(right.time) ||
    left.kind.localeCompare(right.kind),
  )
}

export async function updateHourlyRecord(
  input: UpdateHourlyRecordInput,
): Promise<string | null> {
  const pool = await getLocalDbPool()
  await ensureTable(pool, 'checkpostingdb')
  const result = await pool
    .request()
    .input('id', sql.Int, input.id)
    .input('entryDate', sql.Date, input.entryDate)
    .input('timeValue', sql.VarChar(50), input.time)
    .input('shellQty', sql.Int, input.shellQty)
    .input('ringQty', sql.Int, input.ringQty)
    .input('jpopsQty', sql.Int, input.jpopsQty)
    .input('remarks', sql.VarChar(50), input.remarks)
    .input('locationName', sql.VarChar(50), input.locationName)
    .input('category', sql.VarChar(10), input.kind)
    .query<{ syncId: string }>(`
      UPDATE dbo.dts_hourly_entry
      SET
        entry_date = @entryDate,
        time_value = @timeValue,
        shell_qty = @shellQty,
        ring_qty = @ringQty,
        jpops_qty = @jpopsQty,
        Remarks = @remarks,
        sync_id = COALESCE(sync_id, NEWID()),
        headq_synced_at = NULL,
        headq_sync_error = NULL
      OUTPUT CONVERT(VARCHAR(36), INSERTED.sync_id) AS syncId
      WHERE entry_id = @id
        AND category = @category
        AND locationname = @locationName
    `)

  if (result.rowsAffected[0] !== 1) {
    throw new Error('The record was not found or is no longer available for this location. Refresh the records and try again.')
  }

  const syncId = result.recordset[0]?.syncId
  if (!syncId) {
    throw new Error('The updated record has no sync ID and could not be queued for OracleDB synchronization.')
  }

  return syncEntriesImmediately(
    pool,
    [syncId],
    'The POS record was updated, but OracleDB sync failed.',
  )
}

export async function deleteHourlyRecord(
  input: DeleteHourlyRecordInput,
): Promise<boolean> {
  const pool = await getLocalDbPool()
  await ensureTable(pool, 'checkpostingdb')
  await ensureDeletionOutbox(pool)

  const transaction = new sql.Transaction(pool)
  await transaction.begin()
  let syncId: string

  try {
    const record = await new sql.Request(transaction)
      .input('id', sql.Int, input.id)
      .input('category', sql.VarChar(10), input.kind)
      .input('locationName', sql.VarChar(50), input.locationName)
      .query<{ syncId: string }>(`
        SELECT CONVERT(VARCHAR(36), sync_id) AS syncId
        FROM dbo.dts_hourly_entry WITH (UPDLOCK, HOLDLOCK)
        WHERE entry_id = @id
          AND category = @category
          AND locationname = @locationName
      `)

    syncId = record.recordset[0]?.syncId
    if (!syncId) {
      throw new Error('The record was not found or is no longer available for this location. Refresh the records and try again.')
    }

    await new sql.Request(transaction)
      .input('syncId', sql.UniqueIdentifier, syncId)
      .query(`
        INSERT INTO dbo.dts_hourly_entry_deletion_outbox (sync_id)
        VALUES (@syncId)
      `)

    const deleted = await new sql.Request(transaction)
      .input('id', sql.Int, input.id)
      .input('category', sql.VarChar(10), input.kind)
      .input('locationName', sql.VarChar(50), input.locationName)
      .input('syncId', sql.UniqueIdentifier, syncId)
      .query(`
        DELETE FROM dbo.dts_hourly_entry
        WHERE entry_id = @id
          AND category = @category
          AND locationname = @locationName
          AND sync_id = @syncId
      `)

    if (deleted.rowsAffected[0] !== 1) {
      throw new Error('The record changed before it could be deleted. Refresh the records and try again.')
    }

    await transaction.commit()
  } catch (error) {
    await transaction.rollback().catch(() => undefined)
    throw error
  }

  try {
    await syncPendingHourlyEntries([syncId])
  } catch (error) {
    console.error(`Unable to sync hourly record deletion ${syncId} to OracleDB.`, error)
  }

  const pending = await pool.request()
    .input('syncId', sql.UniqueIdentifier, syncId)
    .query<{ pending: number }>(`
      SELECT CASE WHEN EXISTS (
        SELECT 1
        FROM dbo.dts_hourly_entry_deletion_outbox
        WHERE sync_id = @syncId
      ) THEN 1 ELSE 0 END AS pending
    `)

  return Number(pending.recordset[0]?.pending ?? 0) === 1
}

export async function loadHourlyReportSources(
  input: HourlyDailyReportInput,
): Promise<HourlyReportSources> {
  const pool = await getLocalDbPool()

  const [produceResult, wasteResult, transferResult, salesResult, posWasteResult, posFocResult] = await Promise.all([
    pool
      .request()
      .input('businessDate', sql.Date, input.businessDate)
      .input('locationName', sql.VarChar(50), input.locationName)
      .query(`
        SELECT
          LTRIM(RTRIM(time_value)) AS time,
          LTRIM(RTRIM(Remarks)) AS remarks,
          SUM(CASE
            WHEN UPPER(LTRIM(RTRIM(Remarks))) = 'RECEIVED DONUTS' THEN ABS(ISNULL(shell_qty, 0))
            ELSE ISNULL(shell_qty, 0)
          END) AS shellQty,
          SUM(CASE
            WHEN UPPER(LTRIM(RTRIM(Remarks))) = 'RECEIVED DONUTS' THEN ABS(ISNULL(ring_qty, 0))
            ELSE ISNULL(ring_qty, 0)
          END) AS ringQty,
          SUM(CASE
            WHEN UPPER(LTRIM(RTRIM(Remarks))) = 'RECEIVED DONUTS' THEN ABS(ISNULL(jpops_qty, 0))
            ELSE ISNULL(jpops_qty, 0)
          END) AS jpopsQty
        FROM dbo.dts_hourly_entry
        WHERE category = 'produce'
          AND entry_date = @businessDate
          AND locationname = @locationName
        GROUP BY time_value, Remarks
      `),
    pool
      .request()
      .input('businessDate', sql.Date, input.businessDate)
      .input('locationName', sql.VarChar(50), input.locationName)
      .query(`
        SELECT
          LTRIM(RTRIM(time_value)) AS time,
          LTRIM(RTRIM(Remarks)) AS remarks,
          SUM(ISNULL(shell_qty, 0)) AS shellQty,
          SUM(ISNULL(ring_qty, 0)) AS ringQty,
          SUM(ISNULL(jpops_qty, 0)) AS jpopsQty
        FROM dbo.dts_hourly_entry
        WHERE category = 'waste'
          AND entry_date = @businessDate
          AND locationname = @locationName
        GROUP BY time_value, Remarks
      `),
    pool
      .request()
      .input('businessDate', sql.Date, input.businessDate)
      .input('locationName', sql.VarChar(50), input.locationName)
      .query(`
        SELECT
          LTRIM(RTRIM(time_value)) AS time,
          LTRIM(RTRIM(Remarks)) AS remarks,
          SUM(ISNULL(shell_qty, 0)) AS shellQty,
          SUM(ISNULL(ring_qty, 0)) AS ringQty,
          SUM(ISNULL(jpops_qty, 0)) AS jpopsQty
        FROM dbo.dts_hourly_entry
        WHERE category = 'transfers'
          AND entry_date = @businessDate
          AND locationname = @locationName
        GROUP BY time_value, Remarks
      `),
    pool
      .request()
      .input('businessDate', sql.Date, input.businessDate)
      .query(`
        SELECT
          LTRIM(RTRIM(HourRange)) AS hourRange,
          SUM(ISNULL(RingSold, 0)) AS ringSold,
          SUM(ISNULL(ShellSold, 0)) AS shellSold,
          SUM(ISNULL(JpopsSold, 0)) AS jpopsSold,
          SUM(ISNULL(jclubsold, 0)) AS jclubSold
        FROM dbo.v_donutsold
        WHERE CAST(DateSold AS date) = @businessDate
        GROUP BY HourRange
      `),
    pool
      .request()
      .input('businessDate', sql.Date, input.businessDate)
      .query(`
        SELECT
          SUM(CASE WHEN UPPER(LTRIM(RTRIM(Category))) = 'RING' THEN ISNULL(qty, 0) ELSE 0 END) AS ringWaste,
          SUM(CASE WHEN UPPER(LTRIM(RTRIM(Category))) = 'SHELL' THEN ISNULL(qty, 0) ELSE 0 END) AS shellWaste,
          SUM(CASE WHEN UPPER(LTRIM(RTRIM(Category))) = 'JPOPS' THEN ISNULL(qty, 0) ELSE 0 END) AS jpopsWaste
        FROM dbo.v_itemdetail
        WHERE UPPER(LTRIM(RTRIM(rvc_type))) = 'FOC WASTE'
          AND DetailPostingTime >= @businessDate
          AND DetailPostingTime < DATEADD(day, 1, @businessDate)
      `),
    pool
      .request()
      .input('businessDate', sql.Date, input.businessDate)
      .query(`
        SELECT
          SUM(CASE WHEN UPPER(LTRIM(RTRIM(Category))) = 'RING' THEN ISNULL(qty, 0) ELSE 0 END) AS ringFoc,
          SUM(CASE WHEN UPPER(LTRIM(RTRIM(Category))) = 'SHELL' THEN ISNULL(qty, 0) ELSE 0 END) AS shellFoc,
          SUM(CASE WHEN UPPER(LTRIM(RTRIM(Category))) = 'JPOPS' THEN ISNULL(qty, 0) ELSE 0 END) AS jpopsFoc,
          SUM(CASE WHEN UPPER(LTRIM(RTRIM(Category))) = 'JCLUB' THEN ISNULL(qty, 0) ELSE 0 END) AS jclubFoc
        FROM dbo.v_itemdetail
        WHERE UPPER(LTRIM(RTRIM(rvc_type))) = 'FOC WASTE'
          AND DetailPostingTime >= @businessDate
          AND DetailPostingTime < DATEADD(day, 1, @businessDate)
      `),
  ])

  return {
    produce: produceResult.recordset.map((row): HourlyReportSourceRow => ({
      time: String(row.time ?? ''),
      remarks: String(row.remarks ?? ''),
      shellQty: Number(row.shellQty ?? 0),
      ringQty: Number(row.ringQty ?? 0),
      jpopsQty: Number(row.jpopsQty ?? 0),
    })),
    waste: wasteResult.recordset.map((row): HourlyReportSourceRow => ({
      time: String(row.time ?? ''),
      remarks: String(row.remarks ?? ''),
      shellQty: Number(row.shellQty ?? 0),
      ringQty: Number(row.ringQty ?? 0),
      jpopsQty: Number(row.jpopsQty ?? 0),
    })),
    transfers: transferResult.recordset.map((row): HourlyReportSourceRow => ({
      time: String(row.time ?? ''),
      remarks: String(row.remarks ?? ''),
      shellQty: Number(row.shellQty ?? 0),
      ringQty: Number(row.ringQty ?? 0),
      jpopsQty: Number(row.jpopsQty ?? 0),
    })),
    sales: salesResult.recordset.map((row): HourlySalesSourceRow => ({
      hourRange: String(row.hourRange ?? ''),
      ringSold: Number(row.ringSold ?? 0),
      shellSold: Number(row.shellSold ?? 0),
      jpopsSold: Number(row.jpopsSold ?? 0),
      jclubSold: Number(row.jclubSold ?? 0),
    })),
    posWaste: {
      ring: Number(posWasteResult.recordset[0]?.ringWaste ?? 0),
      shell: Number(posWasteResult.recordset[0]?.shellWaste ?? 0),
      jpops: Number(posWasteResult.recordset[0]?.jpopsWaste ?? 0),
    },
    posFoc: {
      ring: Number(posFocResult.recordset[0]?.ringFoc ?? 0),
      shell: Number(posFocResult.recordset[0]?.shellFoc ?? 0),
      jpops: Number(posFocResult.recordset[0]?.jpopsFoc ?? 0),
      jclub: Number(posFocResult.recordset[0]?.jclubFoc ?? 0),
    },
  }
}
