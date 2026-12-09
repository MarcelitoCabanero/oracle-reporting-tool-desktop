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
