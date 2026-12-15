IF OBJECT_ID(N'dbo.dts_viber_sales_eod', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.dts_viber_sales_eod (
    eod_id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_dts_viber_sales_eod PRIMARY KEY,
    locationname VARCHAR(50) NOT NULL,
    businessdate DATE NOT NULL,
    status VARCHAR(20) NOT NULL CONSTRAINT DF_dts_viber_sales_eod_status DEFAULT ('Pending'),
    manager_name NVARCHAR(120) NOT NULL,
    remarks NVARCHAR(1000) NULL,
    verified_by NVARCHAR(120) NULL,
    verified_at DATETIME2(7) NULL,
    last_transaction_time VARCHAR(20) NULL,

    -- Sales & Target Performance
    net_sales DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_net_sales DEFAULT (0),
    target_net_sales DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_target_net_sales DEFAULT (0),
    net_sales_achieve_pct DECIMAL(9,2) NOT NULL CONSTRAINT DF_vse_net_sales_achieve_pct DEFAULT (0),
    cum_net_sales DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_cum_net_sales DEFAULT (0),
    monthly_target_net_sales DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_monthly_target_net_sales DEFAULT (0),
    cum_achieve_pct DECIMAL(9,2) NOT NULL CONSTRAINT DF_vse_cum_achieve_pct DEFAULT (0),
    customer_count INT NOT NULL CONSTRAINT DF_vse_customer_count DEFAULT (0),
    apc DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_apc DEFAULT (0),

    -- Manpower Budget
    man_hours DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_man_hours DEFAULT (0),
    cost_of_staff DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_cost_of_staff DEFAULT (0),
    cs_pct DECIMAL(9,2) NOT NULL CONSTRAINT DF_vse_cs_pct DEFAULT (0),

    -- Discounts
    sc_disc_qty INT NOT NULL CONSTRAINT DF_vse_sc_disc_qty DEFAULT (0),
    sc_disc_amt DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_sc_disc_amt DEFAULT (0),
    pwd_disc_qty INT NOT NULL CONSTRAINT DF_vse_pwd_disc_qty DEFAULT (0),
    pwd_disc_amt DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_pwd_disc_amt DEFAULT (0),
    emp_disc_qty INT NOT NULL CONSTRAINT DF_vse_emp_disc_qty DEFAULT (0),
    emp_disc_amt DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_emp_disc_amt DEFAULT (0),

    -- MSR Categories
    donut_sold_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_donut_sold_qty DEFAULT (0),
    donut_sold_amt DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_donut_sold_amt DEFAULT (0),
    beverage_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_beverage_qty DEFAULT (0),
    beverage_amt DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_beverage_amt DEFAULT (0),
    jpops_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_jpops_qty DEFAULT (0),
    jpops_amt DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_jpops_amt DEFAULT (0),
    jclub_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_jclub_qty DEFAULT (0),
    jclub_amt DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_jclub_amt DEFAULT (0),
    pastry_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_pastry_qty DEFAULT (0),
    pastry_amt DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_pastry_amt DEFAULT (0),
    jcool_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_jcool_qty DEFAULT (0),
    jcool_amt DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_jcool_amt DEFAULT (0),

    -- Menu Item Highlights (v_menuitem_summary)
    family_treats_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_family_treats_qty DEFAULT (0),
    hot_food_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_hot_food_qty DEFAULT (0),
    premium_donuts_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_premium_donuts_qty DEFAULT (0),
    sig_drinks_20g_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_sig_drinks_20g_qty DEFAULT (0),
    sig_drinks_10g_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_sig_drinks_10g_qty DEFAULT (0),
    merchandise_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_merchandise_qty DEFAULT (0),
    merchandise_amt DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_merchandise_amt DEFAULT (0),
    eco_bag_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_eco_bag_qty DEFAULT (0),
    eco_bag_amt DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_eco_bag_amt DEFAULT (0),

    -- Hourly Sales Donut Summary
    waste_plain_wp DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_waste_plain_wp DEFAULT (0),
    waste_topping_wt DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_waste_topping_wt DEFAULT (0),
    waste_dough_pcs DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_waste_dough_pcs DEFAULT (0),
    waste_dough_grams DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_waste_dough_grams DEFAULT (0),
    raw_waste DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_raw_waste DEFAULT (0),
    waste_frozen_dough DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_waste_frozen_dough DEFAULT (0),
    waste_estimate_we DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_waste_estimate_we DEFAULT (0),
    waste_plain_wpl DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_waste_plain_wpl DEFAULT (0),
    waste_sales_ws DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_waste_sales_ws DEFAULT (0),
    waste_jpops_boxes DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_waste_jpops_boxes DEFAULT (0),
    staff_meal_pcs DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_staff_meal_pcs DEFAULT (0),

    -- Percentage Allocation
    alloc_sold_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_alloc_sold_qty DEFAULT (0),
    alloc_sold_pct DECIMAL(9,2) NOT NULL CONSTRAINT DF_vse_alloc_sold_pct DEFAULT (0),
    alloc_foc_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_alloc_foc_qty DEFAULT (0),
    alloc_foc_pct DECIMAL(9,2) NOT NULL CONSTRAINT DF_vse_alloc_foc_pct DEFAULT (0),
    alloc_waste_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_alloc_waste_qty DEFAULT (0),
    alloc_waste_pct DECIMAL(9,2) NOT NULL CONSTRAINT DF_vse_alloc_waste_pct DEFAULT (0),
    alloc_buffer_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_alloc_buffer_qty DEFAULT (0),
    alloc_buffer_pct DECIMAL(9,2) NOT NULL CONSTRAINT DF_vse_alloc_buffer_pct DEFAULT (0),
    alloc_variance_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_alloc_variance_qty DEFAULT (0),
    alloc_variance_pct DECIMAL(9,2) NOT NULL CONSTRAINT DF_vse_alloc_variance_pct DEFAULT (0),
    alloc_transfer_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_alloc_transfer_qty DEFAULT (0),
    alloc_transfer_pct DECIMAL(9,2) NOT NULL CONSTRAINT DF_vse_alloc_transfer_pct DEFAULT (0),
    alloc_produced_qty DECIMAL(18,2) NOT NULL CONSTRAINT DF_vse_alloc_produced_qty DEFAULT (0),

    -- Last 4 Hours Sold Donuts (JSON array of { hourLabel, ringQty, shellQty })
    last_4_hours_json NVARCHAR(MAX) NULL,

    -- Audit & Sync Outbox
    submitted_by VARCHAR(50) NULL,
    submitted_at DATETIME2(7) NOT NULL CONSTRAINT DF_dts_viber_sales_eod_submitted_at DEFAULT (DATEADD(HOUR, 8, SYSUTCDATETIME())),
    updated_at DATETIME2(7) NOT NULL CONSTRAINT DF_dts_viber_sales_eod_updated_at DEFAULT (DATEADD(HOUR, 8, SYSUTCDATETIME())),
    sync_id UNIQUEIDENTIFIER NULL CONSTRAINT DF_dts_viber_sales_eod_sync_id DEFAULT (NEWID()),
    headq_synced_at DATETIME2(7) NULL,
    headq_sync_error NVARCHAR(1000) NULL,
    CONSTRAINT CK_dts_viber_sales_eod_status CHECK (status IN ('Pending', 'Verified'))
  );
END;

DECLARE @viberSalesEodColumns TABLE (
  [column_name] sysname NOT NULL PRIMARY KEY,
  [column_definition] nvarchar(500) NOT NULL
);
INSERT INTO @viberSalesEodColumns ([column_name], [column_definition])
VALUES
  (N'eod_id', N'int IDENTITY(1,1) NOT NULL'),
  (N'locationname', N'varchar(50) NULL'),
  (N'businessdate', N'date NULL'),
  (N'status', N'varchar(20) NOT NULL CONSTRAINT [DF_dts_viber_sales_eod_status] DEFAULT (''Pending'') WITH VALUES'),
  (N'manager_name', N'nvarchar(120) NULL'),
  (N'remarks', N'nvarchar(1000) NULL'),
  (N'verified_by', N'nvarchar(120) NULL'),
  (N'verified_at', N'datetime2(7) NULL'),
  (N'last_transaction_time', N'varchar(20) NULL'),
  (N'net_sales', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_net_sales] DEFAULT (0) WITH VALUES'),
  (N'target_net_sales', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_target_net_sales] DEFAULT (0) WITH VALUES'),
  (N'net_sales_achieve_pct', N'decimal(9, 2) NOT NULL CONSTRAINT [DF_vse_net_sales_achieve_pct] DEFAULT (0) WITH VALUES'),
  (N'cum_net_sales', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_cum_net_sales] DEFAULT (0) WITH VALUES'),
  (N'monthly_target_net_sales', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_monthly_target_net_sales] DEFAULT (0) WITH VALUES'),
  (N'cum_achieve_pct', N'decimal(9, 2) NOT NULL CONSTRAINT [DF_vse_cum_achieve_pct] DEFAULT (0) WITH VALUES'),
  (N'customer_count', N'int NOT NULL CONSTRAINT [DF_vse_customer_count] DEFAULT (0) WITH VALUES'),
  (N'apc', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_apc] DEFAULT (0) WITH VALUES'),
  (N'man_hours', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_man_hours] DEFAULT (0) WITH VALUES'),
  (N'cost_of_staff', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_cost_of_staff] DEFAULT (0) WITH VALUES'),
  (N'cs_pct', N'decimal(9, 2) NOT NULL CONSTRAINT [DF_vse_cs_pct] DEFAULT (0) WITH VALUES'),
  (N'sc_disc_qty', N'int NOT NULL CONSTRAINT [DF_vse_sc_disc_qty] DEFAULT (0) WITH VALUES'),
  (N'sc_disc_amt', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_sc_disc_amt] DEFAULT (0) WITH VALUES'),
  (N'pwd_disc_qty', N'int NOT NULL CONSTRAINT [DF_vse_pwd_disc_qty] DEFAULT (0) WITH VALUES'),
  (N'pwd_disc_amt', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_pwd_disc_amt] DEFAULT (0) WITH VALUES'),
  (N'emp_disc_qty', N'int NOT NULL CONSTRAINT [DF_vse_emp_disc_qty] DEFAULT (0) WITH VALUES'),
  (N'emp_disc_amt', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_emp_disc_amt] DEFAULT (0) WITH VALUES'),
  (N'donut_sold_qty', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_donut_sold_qty] DEFAULT (0) WITH VALUES'),
  (N'donut_sold_amt', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_donut_sold_amt] DEFAULT (0) WITH VALUES'),
  (N'beverage_qty', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_beverage_qty] DEFAULT (0) WITH VALUES'),
  (N'beverage_amt', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_beverage_amt] DEFAULT (0) WITH VALUES'),
  (N'jpops_qty', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_jpops_qty] DEFAULT (0) WITH VALUES'),
  (N'jpops_amt', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_jpops_amt] DEFAULT (0) WITH VALUES'),
  (N'jclub_qty', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_jclub_qty] DEFAULT (0) WITH VALUES'),
  (N'jclub_amt', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_jclub_amt] DEFAULT (0) WITH VALUES'),
  (N'pastry_qty', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_pastry_qty] DEFAULT (0) WITH VALUES'),
  (N'pastry_amt', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_pastry_amt] DEFAULT (0) WITH VALUES'),
  (N'jcool_qty', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_jcool_qty] DEFAULT (0) WITH VALUES'),
  (N'jcool_amt', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_jcool_amt] DEFAULT (0) WITH VALUES'),
  (N'family_treats_qty', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_family_treats_qty] DEFAULT (0) WITH VALUES'),
  (N'hot_food_qty', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_hot_food_qty] DEFAULT (0) WITH VALUES'),
  (N'premium_donuts_qty', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_premium_donuts_qty] DEFAULT (0) WITH VALUES'),
  (N'sig_drinks_20g_qty', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_sig_drinks_20g_qty] DEFAULT (0) WITH VALUES'),
  (N'sig_drinks_10g_qty', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_sig_drinks_10g_qty] DEFAULT (0) WITH VALUES'),
  (N'merchandise_qty', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_merchandise_qty] DEFAULT (0) WITH VALUES'),
  (N'merchandise_amt', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_merchandise_amt] DEFAULT (0) WITH VALUES'),
  (N'eco_bag_qty', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_eco_bag_qty] DEFAULT (0) WITH VALUES'),
  (N'eco_bag_amt', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_eco_bag_amt] DEFAULT (0) WITH VALUES'),
  (N'waste_plain_wp', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_waste_plain_wp] DEFAULT (0) WITH VALUES'),
  (N'waste_topping_wt', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_waste_topping_wt] DEFAULT (0) WITH VALUES'),
  (N'waste_dough_pcs', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_waste_dough_pcs] DEFAULT (0) WITH VALUES'),
  (N'waste_dough_grams', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_waste_dough_grams] DEFAULT (0) WITH VALUES'),
  (N'raw_waste', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_raw_waste] DEFAULT (0) WITH VALUES'),
  (N'waste_frozen_dough', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_waste_frozen_dough] DEFAULT (0) WITH VALUES'),
  (N'waste_estimate_we', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_waste_estimate_we] DEFAULT (0) WITH VALUES'),
  (N'waste_plain_wpl', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_waste_plain_wpl] DEFAULT (0) WITH VALUES'),
  (N'waste_sales_ws', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_waste_sales_ws] DEFAULT (0) WITH VALUES'),
  (N'waste_jpops_boxes', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_waste_jpops_boxes] DEFAULT (0) WITH VALUES'),
  (N'staff_meal_pcs', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_staff_meal_pcs] DEFAULT (0) WITH VALUES'),
  (N'alloc_sold_qty', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_alloc_sold_qty] DEFAULT (0) WITH VALUES'),
  (N'alloc_sold_pct', N'decimal(9, 2) NOT NULL CONSTRAINT [DF_vse_alloc_sold_pct] DEFAULT (0) WITH VALUES'),
  (N'alloc_foc_qty', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_alloc_foc_qty] DEFAULT (0) WITH VALUES'),
  (N'alloc_foc_pct', N'decimal(9, 2) NOT NULL CONSTRAINT [DF_vse_alloc_foc_pct] DEFAULT (0) WITH VALUES'),
  (N'alloc_waste_qty', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_alloc_waste_qty] DEFAULT (0) WITH VALUES'),
  (N'alloc_waste_pct', N'decimal(9, 2) NOT NULL CONSTRAINT [DF_vse_alloc_waste_pct] DEFAULT (0) WITH VALUES'),
  (N'alloc_buffer_qty', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_alloc_buffer_qty] DEFAULT (0) WITH VALUES'),
  (N'alloc_buffer_pct', N'decimal(9, 2) NOT NULL CONSTRAINT [DF_vse_alloc_buffer_pct] DEFAULT (0) WITH VALUES'),
  (N'alloc_variance_qty', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_alloc_variance_qty] DEFAULT (0) WITH VALUES'),
  (N'alloc_variance_pct', N'decimal(9, 2) NOT NULL CONSTRAINT [DF_vse_alloc_variance_pct] DEFAULT (0) WITH VALUES'),
  (N'alloc_transfer_qty', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_alloc_transfer_qty] DEFAULT (0) WITH VALUES'),
  (N'alloc_transfer_pct', N'decimal(9, 2) NOT NULL CONSTRAINT [DF_vse_alloc_transfer_pct] DEFAULT (0) WITH VALUES'),
  (N'alloc_produced_qty', N'decimal(18, 2) NOT NULL CONSTRAINT [DF_vse_alloc_produced_qty] DEFAULT (0) WITH VALUES'),
  (N'last_4_hours_json', N'nvarchar(max) NULL'),
  (N'submitted_by', N'varchar(50) NULL'),
  (N'submitted_at', N'datetime2(7) NOT NULL CONSTRAINT [DF_dts_viber_sales_eod_submitted_at] DEFAULT (DATEADD(HOUR, 8, SYSUTCDATETIME())) WITH VALUES'),
  (N'updated_at', N'datetime2(7) NOT NULL CONSTRAINT [DF_dts_viber_sales_eod_updated_at] DEFAULT (DATEADD(HOUR, 8, SYSUTCDATETIME())) WITH VALUES'),
  (N'sync_id', N'uniqueidentifier NULL CONSTRAINT [DF_dts_viber_sales_eod_sync_id] DEFAULT (NEWID()) WITH VALUES'),
  (N'headq_synced_at', N'datetime2(7) NULL'),
  (N'headq_sync_error', N'nvarchar(1000) NULL');

DECLARE @viberSalesEodColumnName sysname;
DECLARE @viberSalesEodColumnDefinition nvarchar(500);
DECLARE @viberSalesEodSql nvarchar(max);
DECLARE viberSalesEodColumnCursor CURSOR LOCAL FAST_FORWARD FOR
  SELECT [column_name], [column_definition]
  FROM @viberSalesEodColumns;

OPEN viberSalesEodColumnCursor;
FETCH NEXT FROM viberSalesEodColumnCursor INTO @viberSalesEodColumnName, @viberSalesEodColumnDefinition;
WHILE @@FETCH_STATUS = 0
BEGIN
  IF COL_LENGTH(N'dbo.dts_viber_sales_eod', @viberSalesEodColumnName) IS NULL
  BEGIN
    SET @viberSalesEodSql = N'ALTER TABLE [dbo].[dts_viber_sales_eod] ADD '
      + QUOTENAME(@viberSalesEodColumnName) + N' ' + @viberSalesEodColumnDefinition;
    EXEC sys.sp_executesql @viberSalesEodSql;
  END;

  FETCH NEXT FROM viberSalesEodColumnCursor INTO @viberSalesEodColumnName, @viberSalesEodColumnDefinition;
END;
CLOSE viberSalesEodColumnCursor;
DEALLOCATE viberSalesEodColumnCursor;

IF NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE object_id = OBJECT_ID(N'dbo.dts_viber_sales_eod')
    AND name = N'UX_dts_viber_sales_eod_location_date'
)
  CREATE UNIQUE INDEX UX_dts_viber_sales_eod_location_date
    ON dbo.dts_viber_sales_eod(locationname, businessdate);

IF NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE object_id = OBJECT_ID(N'dbo.dts_viber_sales_eod')
    AND name = N'UX_dts_viber_sales_eod_sync_id'
)
  CREATE UNIQUE INDEX UX_dts_viber_sales_eod_sync_id
    ON dbo.dts_viber_sales_eod(sync_id) WHERE sync_id IS NOT NULL;
