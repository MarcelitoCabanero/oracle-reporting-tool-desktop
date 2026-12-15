USE [CheckPostingDB]
GO
/****** Object:  Table [dbo].[dts_hourly_entry]    Script Date: 11/26/2026 10:35:44 AM ******/
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID(N'dbo.dts_hourly_entry', N'U') IS NULL
BEGIN
CREATE TABLE [dbo].[dts_hourly_entry](
	[entry_id] [int] IDENTITY(1,1) NOT NULL,
	[category] [varchar](10) NOT NULL,
	[time_value] [varchar](50) NOT NULL,
	[entry_date] [date] NOT NULL,
	[shell_qty] [int] NOT NULL,
	[ring_qty] [int] NOT NULL,
	[jpops_qty] [int] NOT NULL,
	[Remarks] [varchar](50) NULL,
	[locationname] [varchar](50) NULL,
	[businessdate] [date] NOT NULL,
	[created_at] [datetime2](7) NULL,
	[sync_id] [uniqueidentifier] NULL,
	[source_entry_id] [int] NULL,
	[source_device_id] [uniqueidentifier] NULL,
	[headq_synced_at] [datetime2](7) NULL,
	[headq_sync_error] [nvarchar](1000) NULL,
 CONSTRAINT [PK_dts_hourly_entry] PRIMARY KEY CLUSTERED
(
	[entry_id] ASC
)WITH (PAD_INDEX = OFF, STATISTICS_NORECOMPUTE = OFF, IGNORE_DUP_KEY = OFF, ALLOW_ROW_LOCKS = ON, ALLOW_PAGE_LOCKS = ON) ON [PRIMARY],
 CONSTRAINT [UQ_dts_hourly_entry_location_time_category] UNIQUE NONCLUSTERED
(
	[locationname] ASC,
	[time_value] ASC,
	[entry_date] ASC,
	[Remarks] ASC,
	[category] ASC
)WITH (PAD_INDEX = OFF, STATISTICS_NORECOMPUTE = OFF, IGNORE_DUP_KEY = OFF, ALLOW_ROW_LOCKS = ON, ALLOW_PAGE_LOCKS = ON) ON [PRIMARY]
) ON [PRIMARY]
END
GO
/****** Object:  Table [dbo].[dts_summary_input]    Script Date: 11/26/2026 10:35:45 AM ******/
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID(N'dbo.dts_summary_input', N'U') IS NULL
BEGIN
CREATE TABLE [dbo].[dts_summary_input](
	[entry_id] [int] IDENTITY(1,1) NOT NULL,
	[locationname] [varchar](50) NOT NULL,
	[date_from] [date] NOT NULL,
	[date_to] [date] NOT NULL,
	[promotions_ring] [decimal](18, 4) NULL,
	[promotions_shell] [decimal](18, 4) NULL,
	[training_ring] [decimal](18, 4) NULL,
	[training_shell] [decimal](18, 4) NULL,
	[staff_meal_ring] [decimal](18, 4) NULL,
	[staff_meal_shell] [decimal](18, 4) NULL,
	[waste_dough_grams_ring] [decimal](18, 4) NULL,
	[waste_dough_grams_shell] [decimal](18, 4) NULL,
	[waste_frozen_dough_ring] [decimal](18, 4) NULL,
	[waste_frozen_dough_shell] [decimal](18, 4) NULL,
	[buffer_we_ring] [decimal](18, 4) NULL,
	[buffer_we_shell] [decimal](18, 4) NULL,
	[buffer_wpl_ring] [decimal](18, 4) NULL,
	[buffer_wpl_shell] [decimal](18, 4) NULL,
	[buffer_ws_ring] [decimal](18, 4) NULL,
	[buffer_ws_shell] [decimal](18, 4) NULL,
	[buffer_jpops_ring] [decimal](18, 4) NULL,
	[buffer_jpops_shell] [decimal](18, 4) NULL,
	[created_at] [datetime2](7) NOT NULL,
	[updated_at] [datetime2](7) NOT NULL,
	[sync_id] [uniqueidentifier] NULL,
	[headq_synced_at] [datetime2](7) NULL,
	[headq_sync_error] [nvarchar](1000) NULL,
 CONSTRAINT [PK_dts_summary_input] PRIMARY KEY CLUSTERED
(
	[entry_id] ASC
)WITH (PAD_INDEX = OFF, STATISTICS_NORECOMPUTE = OFF, IGNORE_DUP_KEY = OFF, ALLOW_ROW_LOCKS = ON, ALLOW_PAGE_LOCKS = ON) ON [PRIMARY]
) ON [PRIMARY]
END
GO
IF COL_LENGTH(N'dbo.dts_summary_input', N'buffer_we_ring') IS NULL
	ALTER TABLE [dbo].[dts_summary_input] ADD [buffer_we_ring] [decimal](18, 4) NULL
GO
IF COL_LENGTH(N'dbo.dts_summary_input', N'buffer_we_shell') IS NULL
	ALTER TABLE [dbo].[dts_summary_input] ADD [buffer_we_shell] [decimal](18, 4) NULL
GO
IF COL_LENGTH(N'dbo.dts_summary_input', N'buffer_wpl_ring') IS NULL
	ALTER TABLE [dbo].[dts_summary_input] ADD [buffer_wpl_ring] [decimal](18, 4) NULL
GO
IF COL_LENGTH(N'dbo.dts_summary_input', N'buffer_wpl_shell') IS NULL
	ALTER TABLE [dbo].[dts_summary_input] ADD [buffer_wpl_shell] [decimal](18, 4) NULL
GO
IF COL_LENGTH(N'dbo.dts_summary_input', N'buffer_ws_ring') IS NULL
	ALTER TABLE [dbo].[dts_summary_input] ADD [buffer_ws_ring] [decimal](18, 4) NULL
GO
IF COL_LENGTH(N'dbo.dts_summary_input', N'buffer_ws_shell') IS NULL
	ALTER TABLE [dbo].[dts_summary_input] ADD [buffer_ws_shell] [decimal](18, 4) NULL
GO
IF COL_LENGTH(N'dbo.dts_summary_input', N'buffer_we_total') IS NOT NULL
	ALTER TABLE [dbo].[dts_summary_input] DROP COLUMN [buffer_we_total]
GO
IF COL_LENGTH(N'dbo.dts_summary_input', N'buffer_wpl_total') IS NOT NULL
	ALTER TABLE [dbo].[dts_summary_input] DROP COLUMN [buffer_wpl_total]
GO
IF COL_LENGTH(N'dbo.dts_summary_input', N'buffer_ws_total') IS NOT NULL
	ALTER TABLE [dbo].[dts_summary_input] DROP COLUMN [buffer_ws_total]
GO
IF NOT EXISTS (
	SELECT 1 FROM sys.default_constraints
	WHERE parent_object_id = OBJECT_ID(N'dbo.dts_hourly_entry')
		AND name = N'DF_dts_hourly_entry_sync_id'
)
	ALTER TABLE [dbo].[dts_hourly_entry] ADD CONSTRAINT [DF_dts_hourly_entry_sync_id] DEFAULT (newid()) FOR [sync_id]
GO
IF NOT EXISTS (
	SELECT 1 FROM sys.default_constraints
	WHERE parent_object_id = OBJECT_ID(N'dbo.dts_summary_input')
		AND name = N'DF_dts_summary_input_created_at'
)
	ALTER TABLE [dbo].[dts_summary_input] ADD CONSTRAINT [DF_dts_summary_input_created_at] DEFAULT (sysutcdatetime()) FOR [created_at]
GO
IF NOT EXISTS (
	SELECT 1 FROM sys.default_constraints
	WHERE parent_object_id = OBJECT_ID(N'dbo.dts_summary_input')
		AND name = N'DF_dts_summary_input_updated_at'
)
	ALTER TABLE [dbo].[dts_summary_input] ADD CONSTRAINT [DF_dts_summary_input_updated_at] DEFAULT (sysutcdatetime()) FOR [updated_at]
GO
IF NOT EXISTS (
	SELECT 1 FROM sys.default_constraints
	WHERE parent_object_id = OBJECT_ID(N'dbo.dts_summary_input')
		AND name = N'DF_dts_summary_input_sync_id'
)
	ALTER TABLE [dbo].[dts_summary_input] ADD CONSTRAINT [DF_dts_summary_input_sync_id] DEFAULT (newid()) FOR [sync_id]
GO
IF NOT EXISTS (
	SELECT 1 FROM sys.check_constraints
	WHERE parent_object_id = OBJECT_ID(N'dbo.dts_hourly_entry')
		AND name = N'CK_dts_hourly_entry_category'
)
	ALTER TABLE [dbo].[dts_hourly_entry] WITH CHECK ADD CONSTRAINT [CK_dts_hourly_entry_category] CHECK ([category] IN ('transfers', 'waste', 'produce'))
GO
ALTER TABLE [dbo].[dts_hourly_entry] CHECK CONSTRAINT [CK_dts_hourly_entry_category]
GO
IF NOT EXISTS (
	SELECT 1 FROM sys.check_constraints
	WHERE parent_object_id = OBJECT_ID(N'dbo.dts_summary_input')
		AND name = N'CK_dts_summary_input_date_range'
)
	ALTER TABLE [dbo].[dts_summary_input] WITH CHECK ADD CONSTRAINT [CK_dts_summary_input_date_range] CHECK ([date_from] <= [date_to])
GO
ALTER TABLE [dbo].[dts_summary_input] CHECK CONSTRAINT [CK_dts_summary_input_date_range]
GO
/****** Object:  Table [dbo].[dts_viber_sales_eod] ******/
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID(N'dbo.dts_viber_sales_eod', N'U') IS NULL
BEGIN
CREATE TABLE [dbo].[dts_viber_sales_eod](
	[eod_id] [int] IDENTITY(1,1) NOT NULL,
	[locationname] [varchar](50) NOT NULL,
	[businessdate] [date] NOT NULL,
	[status] [varchar](20) NOT NULL CONSTRAINT [DF_dts_viber_sales_eod_status] DEFAULT ('Pending'),
	[manager_name] [nvarchar](120) NOT NULL,
	[remarks] [nvarchar](1000) NULL,
	[verified_by] [nvarchar](120) NULL,
	[verified_at] [datetime2](7) NULL,
	[last_transaction_time] [varchar](20) NULL,
	[net_sales] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_net_sales] DEFAULT (0),
	[target_net_sales] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_target_net_sales] DEFAULT (0),
	[net_sales_achieve_pct] [decimal](9, 2) NOT NULL CONSTRAINT [DF_vse_net_sales_achieve_pct] DEFAULT (0),
	[cum_net_sales] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_cum_net_sales] DEFAULT (0),
	[monthly_target_net_sales] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_monthly_target_net_sales] DEFAULT (0),
	[cum_achieve_pct] [decimal](9, 2) NOT NULL CONSTRAINT [DF_vse_cum_achieve_pct] DEFAULT (0),
	[customer_count] [int] NOT NULL CONSTRAINT [DF_vse_customer_count] DEFAULT (0),
	[apc] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_apc] DEFAULT (0),
	[man_hours] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_man_hours] DEFAULT (0),
	[cost_of_staff] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_cost_of_staff] DEFAULT (0),
	[cs_pct] [decimal](9, 2) NOT NULL CONSTRAINT [DF_vse_cs_pct] DEFAULT (0),
	[sc_disc_qty] [int] NOT NULL CONSTRAINT [DF_vse_sc_disc_qty] DEFAULT (0),
	[sc_disc_amt] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_sc_disc_amt] DEFAULT (0),
	[pwd_disc_qty] [int] NOT NULL CONSTRAINT [DF_vse_pwd_disc_qty] DEFAULT (0),
	[pwd_disc_amt] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_pwd_disc_amt] DEFAULT (0),
	[emp_disc_qty] [int] NOT NULL CONSTRAINT [DF_vse_emp_disc_qty] DEFAULT (0),
	[emp_disc_amt] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_emp_disc_amt] DEFAULT (0),
	[donut_sold_qty] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_donut_sold_qty] DEFAULT (0),
	[donut_sold_amt] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_donut_sold_amt] DEFAULT (0),
	[beverage_qty] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_beverage_qty] DEFAULT (0),
	[beverage_amt] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_beverage_amt] DEFAULT (0),
	[jpops_qty] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_jpops_qty] DEFAULT (0),
	[jpops_amt] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_jpops_amt] DEFAULT (0),
	[jclub_qty] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_jclub_qty] DEFAULT (0),
	[jclub_amt] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_jclub_amt] DEFAULT (0),
	[pastry_qty] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_pastry_qty] DEFAULT (0),
	[pastry_amt] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_pastry_amt] DEFAULT (0),
	[jcool_qty] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_jcool_qty] DEFAULT (0),
	[jcool_amt] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_jcool_amt] DEFAULT (0),
	[family_treats_qty] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_family_treats_qty] DEFAULT (0),
	[hot_food_qty] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_hot_food_qty] DEFAULT (0),
	[premium_donuts_qty] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_premium_donuts_qty] DEFAULT (0),
	[sig_drinks_20g_qty] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_sig_drinks_20g_qty] DEFAULT (0),
	[sig_drinks_10g_qty] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_sig_drinks_10g_qty] DEFAULT (0),
	[merchandise_qty] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_merchandise_qty] DEFAULT (0),
	[merchandise_amt] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_merchandise_amt] DEFAULT (0),
	[eco_bag_qty] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_eco_bag_qty] DEFAULT (0),
	[eco_bag_amt] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_eco_bag_amt] DEFAULT (0),
	[waste_plain_wp] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_waste_plain_wp] DEFAULT (0),
	[waste_topping_wt] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_waste_topping_wt] DEFAULT (0),
	[waste_dough_pcs] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_waste_dough_pcs] DEFAULT (0),
	[waste_dough_grams] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_waste_dough_grams] DEFAULT (0),
	[raw_waste] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_raw_waste] DEFAULT (0),
	[waste_frozen_dough] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_waste_frozen_dough] DEFAULT (0),
	[waste_estimate_we] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_waste_estimate_we] DEFAULT (0),
	[waste_plain_wpl] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_waste_plain_wpl] DEFAULT (0),
	[waste_sales_ws] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_waste_sales_ws] DEFAULT (0),
	[waste_jpops_boxes] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_waste_jpops_boxes] DEFAULT (0),
	[staff_meal_pcs] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_staff_meal_pcs] DEFAULT (0),
	[alloc_sold_qty] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_alloc_sold_qty] DEFAULT (0),
	[alloc_sold_pct] [decimal](9, 2) NOT NULL CONSTRAINT [DF_vse_alloc_sold_pct] DEFAULT (0),
	[alloc_foc_qty] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_alloc_foc_qty] DEFAULT (0),
	[alloc_foc_pct] [decimal](9, 2) NOT NULL CONSTRAINT [DF_vse_alloc_foc_pct] DEFAULT (0),
	[alloc_waste_qty] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_alloc_waste_qty] DEFAULT (0),
	[alloc_waste_pct] [decimal](9, 2) NOT NULL CONSTRAINT [DF_vse_alloc_waste_pct] DEFAULT (0),
	[alloc_buffer_qty] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_alloc_buffer_qty] DEFAULT (0),
	[alloc_buffer_pct] [decimal](9, 2) NOT NULL CONSTRAINT [DF_vse_alloc_buffer_pct] DEFAULT (0),
	[alloc_variance_qty] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_alloc_variance_qty] DEFAULT (0),
	[alloc_variance_pct] [decimal](9, 2) NOT NULL CONSTRAINT [DF_vse_alloc_variance_pct] DEFAULT (0),
	[alloc_transfer_qty] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_alloc_transfer_qty] DEFAULT (0),
	[alloc_transfer_pct] [decimal](9, 2) NOT NULL CONSTRAINT [DF_vse_alloc_transfer_pct] DEFAULT (0),
	[alloc_produced_qty] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_alloc_produced_qty] DEFAULT (0),
	[last_4_hours_json] [nvarchar](max) NULL,
	[submitted_by] [varchar](50) NULL,
	[submitted_at] [datetime2](7) NOT NULL CONSTRAINT [DF_dts_viber_sales_eod_submitted_at] DEFAULT (DATEADD(HOUR, 8, SYSUTCDATETIME())),
	[updated_at] [datetime2](7) NOT NULL CONSTRAINT [DF_dts_viber_sales_eod_updated_at] DEFAULT (DATEADD(HOUR, 8, SYSUTCDATETIME())),
	[sync_id] [uniqueidentifier] NULL CONSTRAINT [DF_dts_viber_sales_eod_sync_id] DEFAULT (NEWID()),
	[headq_synced_at] [datetime2](7) NULL,
	[headq_sync_error] [nvarchar](1000) NULL,
 CONSTRAINT [PK_dts_viber_sales_eod] PRIMARY KEY CLUSTERED ([eod_id] ASC),
 CONSTRAINT [CK_dts_viber_sales_eod_status] CHECK ([status] IN ('Pending', 'Verified'))
) ON [PRIMARY]
END
GO
IF NOT EXISTS (
	SELECT 1 FROM sys.indexes
	WHERE object_id = OBJECT_ID(N'dbo.dts_viber_sales_eod')
		AND name = N'UX_dts_viber_sales_eod_location_date'
)
	CREATE UNIQUE INDEX [UX_dts_viber_sales_eod_location_date] ON [dbo].[dts_viber_sales_eod]([locationname], [businessdate])
GO
IF NOT EXISTS (
	SELECT 1 FROM sys.indexes
	WHERE object_id = OBJECT_ID(N'dbo.dts_viber_sales_eod')
		AND name = N'UX_dts_viber_sales_eod_sync_id'
)
	CREATE UNIQUE INDEX [UX_dts_viber_sales_eod_sync_id] ON [dbo].[dts_viber_sales_eod]([sync_id]) WHERE [sync_id] IS NOT NULL
GO
