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
IF COL_LENGTH(N'dbo.dts_hourly_entry', N'entry_id') IS NULL
	ALTER TABLE [dbo].[dts_hourly_entry] ADD [entry_id] [int] IDENTITY(1,1) NOT NULL
GO
IF COL_LENGTH(N'dbo.dts_hourly_entry', N'category') IS NULL
	ALTER TABLE [dbo].[dts_hourly_entry] ADD [category] [varchar](10) NULL
GO
IF COL_LENGTH(N'dbo.dts_hourly_entry', N'time_value') IS NULL
	ALTER TABLE [dbo].[dts_hourly_entry] ADD [time_value] [varchar](50) NULL
GO
IF COL_LENGTH(N'dbo.dts_hourly_entry', N'entry_date') IS NULL
	ALTER TABLE [dbo].[dts_hourly_entry] ADD [entry_date] [date] NULL
GO
IF COL_LENGTH(N'dbo.dts_hourly_entry', N'shell_qty') IS NULL
	ALTER TABLE [dbo].[dts_hourly_entry] ADD [shell_qty] [int] NULL
GO
IF COL_LENGTH(N'dbo.dts_hourly_entry', N'ring_qty') IS NULL
	ALTER TABLE [dbo].[dts_hourly_entry] ADD [ring_qty] [int] NULL
GO
IF COL_LENGTH(N'dbo.dts_hourly_entry', N'jpops_qty') IS NULL
	ALTER TABLE [dbo].[dts_hourly_entry] ADD [jpops_qty] [int] NULL
GO
IF COL_LENGTH(N'dbo.dts_hourly_entry', N'Remarks') IS NULL
	ALTER TABLE [dbo].[dts_hourly_entry] ADD [Remarks] [varchar](50) NULL
GO
IF COL_LENGTH(N'dbo.dts_hourly_entry', N'locationname') IS NULL
	ALTER TABLE [dbo].[dts_hourly_entry] ADD [locationname] [varchar](50) NULL
GO
IF COL_LENGTH(N'dbo.dts_hourly_entry', N'businessdate') IS NULL
	ALTER TABLE [dbo].[dts_hourly_entry] ADD [businessdate] [date] NULL
GO
IF COL_LENGTH(N'dbo.dts_hourly_entry', N'source_entry_id') IS NULL
	ALTER TABLE [dbo].[dts_hourly_entry] ADD [source_entry_id] [int] NULL
GO
IF COL_LENGTH(N'dbo.dts_hourly_entry', N'source_device_id') IS NULL
	ALTER TABLE [dbo].[dts_hourly_entry] ADD [source_device_id] [uniqueidentifier] NULL
GO
IF COL_LENGTH(N'dbo.dts_hourly_entry', N'created_at') IS NULL
	ALTER TABLE [dbo].[dts_hourly_entry] ADD [created_at] [datetime2](7) NULL
GO
IF COL_LENGTH(N'dbo.dts_hourly_entry', N'sync_id') IS NULL
	ALTER TABLE [dbo].[dts_hourly_entry] ADD [sync_id] [uniqueidentifier] NULL
GO
IF COL_LENGTH(N'dbo.dts_hourly_entry', N'headq_synced_at') IS NULL
	ALTER TABLE [dbo].[dts_hourly_entry] ADD [headq_synced_at] [datetime2](7) NULL
GO
IF COL_LENGTH(N'dbo.dts_hourly_entry', N'headq_sync_error') IS NULL
	ALTER TABLE [dbo].[dts_hourly_entry] ADD [headq_sync_error] [nvarchar](1000) NULL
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
	[buffer_jpops_converted] [bit] NOT NULL CONSTRAINT [DF_dts_summary_input_buffer_jpops_converted] DEFAULT (0),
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
IF COL_LENGTH(N'dbo.dts_summary_input', N'entry_id') IS NULL
	ALTER TABLE [dbo].[dts_summary_input] ADD [entry_id] [int] IDENTITY(1,1) NOT NULL
GO
IF COL_LENGTH(N'dbo.dts_summary_input', N'locationname') IS NULL
	ALTER TABLE [dbo].[dts_summary_input] ADD [locationname] [varchar](50) NULL
GO
IF COL_LENGTH(N'dbo.dts_summary_input', N'date_from') IS NULL
	ALTER TABLE [dbo].[dts_summary_input] ADD [date_from] [date] NULL
GO
IF COL_LENGTH(N'dbo.dts_summary_input', N'date_to') IS NULL
	ALTER TABLE [dbo].[dts_summary_input] ADD [date_to] [date] NULL
GO
IF COL_LENGTH(N'dbo.dts_summary_input', N'promotions_ring') IS NULL
	ALTER TABLE [dbo].[dts_summary_input] ADD [promotions_ring] [decimal](18, 4) NULL
GO
IF COL_LENGTH(N'dbo.dts_summary_input', N'promotions_shell') IS NULL
	ALTER TABLE [dbo].[dts_summary_input] ADD [promotions_shell] [decimal](18, 4) NULL
GO
IF COL_LENGTH(N'dbo.dts_summary_input', N'training_ring') IS NULL
	ALTER TABLE [dbo].[dts_summary_input] ADD [training_ring] [decimal](18, 4) NULL
GO
IF COL_LENGTH(N'dbo.dts_summary_input', N'training_shell') IS NULL
	ALTER TABLE [dbo].[dts_summary_input] ADD [training_shell] [decimal](18, 4) NULL
GO
IF COL_LENGTH(N'dbo.dts_summary_input', N'staff_meal_ring') IS NULL
	ALTER TABLE [dbo].[dts_summary_input] ADD [staff_meal_ring] [decimal](18, 4) NULL
GO
IF COL_LENGTH(N'dbo.dts_summary_input', N'staff_meal_shell') IS NULL
	ALTER TABLE [dbo].[dts_summary_input] ADD [staff_meal_shell] [decimal](18, 4) NULL
GO
IF COL_LENGTH(N'dbo.dts_summary_input', N'waste_dough_grams_ring') IS NULL
	ALTER TABLE [dbo].[dts_summary_input] ADD [waste_dough_grams_ring] [decimal](18, 4) NULL
GO
IF COL_LENGTH(N'dbo.dts_summary_input', N'waste_dough_grams_shell') IS NULL
	ALTER TABLE [dbo].[dts_summary_input] ADD [waste_dough_grams_shell] [decimal](18, 4) NULL
GO
IF COL_LENGTH(N'dbo.dts_summary_input', N'waste_frozen_dough_ring') IS NULL
	ALTER TABLE [dbo].[dts_summary_input] ADD [waste_frozen_dough_ring] [decimal](18, 4) NULL
GO
IF COL_LENGTH(N'dbo.dts_summary_input', N'waste_frozen_dough_shell') IS NULL
	ALTER TABLE [dbo].[dts_summary_input] ADD [waste_frozen_dough_shell] [decimal](18, 4) NULL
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
IF COL_LENGTH(N'dbo.dts_summary_input', N'buffer_jpops_ring') IS NULL
	ALTER TABLE [dbo].[dts_summary_input] ADD [buffer_jpops_ring] [decimal](18, 4) NULL
GO
IF COL_LENGTH(N'dbo.dts_summary_input', N'buffer_jpops_shell') IS NULL
	ALTER TABLE [dbo].[dts_summary_input] ADD [buffer_jpops_shell] [decimal](18, 4) NULL
GO
IF OBJECT_ID(N'dbo.dts_summary_input', N'U') IS NOT NULL
	AND COL_LENGTH(N'dbo.dts_summary_input', N'buffer_jpops_converted') IS NULL
BEGIN
	ALTER TABLE [dbo].[dts_summary_input]
		ADD [buffer_jpops_converted] [bit] NOT NULL
			CONSTRAINT [DF_dts_summary_input_buffer_jpops_converted] DEFAULT (0) WITH VALUES;
END
GO
IF COL_LENGTH(N'dbo.dts_summary_input', N'created_at') IS NULL
	ALTER TABLE [dbo].[dts_summary_input] ADD [created_at] [datetime2](7) NOT NULL CONSTRAINT [DF_dts_summary_input_created_at] DEFAULT (sysutcdatetime()) WITH VALUES
GO
IF COL_LENGTH(N'dbo.dts_summary_input', N'updated_at') IS NULL
	ALTER TABLE [dbo].[dts_summary_input] ADD [updated_at] [datetime2](7) NOT NULL CONSTRAINT [DF_dts_summary_input_updated_at] DEFAULT (sysutcdatetime()) WITH VALUES
GO
IF COL_LENGTH(N'dbo.dts_summary_input', N'sync_id') IS NULL
	ALTER TABLE [dbo].[dts_summary_input] ADD [sync_id] [uniqueidentifier] NULL CONSTRAINT [DF_dts_summary_input_sync_id] DEFAULT (newid()) WITH VALUES
GO
IF COL_LENGTH(N'dbo.dts_summary_input', N'headq_synced_at') IS NULL
	ALTER TABLE [dbo].[dts_summary_input] ADD [headq_synced_at] [datetime2](7) NULL
GO
IF COL_LENGTH(N'dbo.dts_summary_input', N'headq_sync_error') IS NULL
	ALTER TABLE [dbo].[dts_summary_input] ADD [headq_sync_error] [nvarchar](1000) NULL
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
	[food_panda_qty] [int] NOT NULL CONSTRAINT [DF_vse_food_panda_qty] DEFAULT (0),
	[food_panda_amt] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_food_panda_amt] DEFAULT (0),
	[grab_qty] [int] NOT NULL CONSTRAINT [DF_vse_grab_qty] DEFAULT (0),
	[grab_amt] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_grab_amt] DEFAULT (0),
	[drive_thru_qty] [int] NOT NULL CONSTRAINT [DF_vse_drive_thru_qty] DEFAULT (0),
	[drive_thru_amt] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_drive_thru_amt] DEFAULT (0),
	[sm_online_qty] [int] NOT NULL CONSTRAINT [DF_vse_sm_online_qty] DEFAULT (0),
	[sm_online_amt] [decimal](18, 2) NOT NULL CONSTRAINT [DF_vse_sm_online_amt] DEFAULT (0),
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
DECLARE @viberSalesEodColumns TABLE (
	[column_name] sysname NOT NULL PRIMARY KEY,
	[column_definition] nvarchar(500) NOT NULL
)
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
	(N'headq_sync_error', N'nvarchar(1000) NULL')

DECLARE @viberSalesEodColumnName sysname
DECLARE @viberSalesEodColumnDefinition nvarchar(500)
DECLARE @viberSalesEodSql nvarchar(max)
DECLARE viberSalesEodColumnCursor CURSOR LOCAL FAST_FORWARD FOR
	SELECT [column_name], [column_definition]
	FROM @viberSalesEodColumns

OPEN viberSalesEodColumnCursor
FETCH NEXT FROM viberSalesEodColumnCursor INTO @viberSalesEodColumnName, @viberSalesEodColumnDefinition
WHILE @@FETCH_STATUS = 0
BEGIN
	IF COL_LENGTH(N'dbo.dts_viber_sales_eod', @viberSalesEodColumnName) IS NULL
	BEGIN
		SET @viberSalesEodSql = N'ALTER TABLE [dbo].[dts_viber_sales_eod] ADD '
			+ QUOTENAME(@viberSalesEodColumnName) + N' ' + @viberSalesEodColumnDefinition
		EXEC sys.sp_executesql @viberSalesEodSql
	END

	FETCH NEXT FROM viberSalesEodColumnCursor INTO @viberSalesEodColumnName, @viberSalesEodColumnDefinition
END
CLOSE viberSalesEodColumnCursor
DEALLOCATE viberSalesEodColumnCursor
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
