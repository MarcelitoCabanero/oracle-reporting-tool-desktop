IF OBJECT_ID(N'dbo.dts_hourly_entry', N'U') IS NOT NULL
BEGIN
  IF COL_LENGTH(N'dbo.dts_hourly_entry', N'source_entry_id') IS NULL
    ALTER TABLE dbo.dts_hourly_entry ADD source_entry_id INT NULL;

  IF COL_LENGTH(N'dbo.dts_hourly_entry', N'source_device_id') IS NULL
    ALTER TABLE dbo.dts_hourly_entry ADD source_device_id UNIQUEIDENTIFIER NULL;
END;
