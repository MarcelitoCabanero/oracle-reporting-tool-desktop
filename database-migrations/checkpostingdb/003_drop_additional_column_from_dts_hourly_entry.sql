IF OBJECT_ID(N'dbo.dts_hourly_entry', N'U') IS NULL
BEGIN
  THROW 50000, 'dbo.dts_hourly_entry must exist before this migration can run.', 1;
END;

IF COL_LENGTH(N'dbo.dts_hourly_entry', N'additional') IS NOT NULL
BEGIN
  ALTER TABLE dbo.dts_hourly_entry
    DROP COLUMN additional;
END;
