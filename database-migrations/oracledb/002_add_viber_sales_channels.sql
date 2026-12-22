IF COL_LENGTH(N'dbo.dts_viber_sales_eod', N'food_panda_qty') IS NULL
  ALTER TABLE dbo.dts_viber_sales_eod ADD food_panda_qty INT NOT NULL CONSTRAINT DF_vse_food_panda_qty DEFAULT (0);

IF COL_LENGTH(N'dbo.dts_viber_sales_eod', N'food_panda_amt') IS NULL
  ALTER TABLE dbo.dts_viber_sales_eod ADD food_panda_amt DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_food_panda_amt DEFAULT (0);

IF COL_LENGTH(N'dbo.dts_viber_sales_eod', N'grab_qty') IS NULL
  ALTER TABLE dbo.dts_viber_sales_eod ADD grab_qty INT NOT NULL CONSTRAINT DF_vse_grab_qty DEFAULT (0);

IF COL_LENGTH(N'dbo.dts_viber_sales_eod', N'grab_amt') IS NULL
  ALTER TABLE dbo.dts_viber_sales_eod ADD grab_amt DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_grab_amt DEFAULT (0);

IF COL_LENGTH(N'dbo.dts_viber_sales_eod', N'drive_thru_qty') IS NULL
  ALTER TABLE dbo.dts_viber_sales_eod ADD drive_thru_qty INT NOT NULL CONSTRAINT DF_vse_drive_thru_qty DEFAULT (0);

IF COL_LENGTH(N'dbo.dts_viber_sales_eod', N'drive_thru_amt') IS NULL
  ALTER TABLE dbo.dts_viber_sales_eod ADD drive_thru_amt DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_drive_thru_amt DEFAULT (0);

IF COL_LENGTH(N'dbo.dts_viber_sales_eod', N'sm_online_qty') IS NULL
  ALTER TABLE dbo.dts_viber_sales_eod ADD sm_online_qty INT NOT NULL CONSTRAINT DF_vse_sm_online_qty DEFAULT (0);

IF COL_LENGTH(N'dbo.dts_viber_sales_eod', N'sm_online_amt') IS NULL
  ALTER TABLE dbo.dts_viber_sales_eod ADD sm_online_amt DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_sm_online_amt DEFAULT (0);
