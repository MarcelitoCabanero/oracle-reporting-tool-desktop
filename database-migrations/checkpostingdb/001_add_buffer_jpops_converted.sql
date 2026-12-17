IF OBJECT_ID(N'dbo.dts_summary_input', N'U') IS NOT NULL
  AND COL_LENGTH(N'dbo.dts_summary_input', N'buffer_jpops_converted') IS NULL
BEGIN
  ALTER TABLE dbo.dts_summary_input
    ADD buffer_jpops_converted BIT NOT NULL
      CONSTRAINT DF_dts_summary_input_buffer_jpops_converted DEFAULT (0) WITH VALUES;
END;
