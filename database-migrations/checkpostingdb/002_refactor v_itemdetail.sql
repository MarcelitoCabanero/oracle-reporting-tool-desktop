IF OBJECT_ID(N'[dbo].[v_itemdetail]', N'V') IS NOT NULL
DROP VIEW [dbo].[v_itemdetail];
GO

SET ANSI_NULLS ON
GO

SET QUOTED_IDENTIFIER ON
GO

CREATE VIEW [dbo].[v_itemdetail]
AS
SELECT        v.ObjectNumber, v.qty, v.amt, v.sys_datetime AS DetailPostingTime, CASE WHEN ObjectNumber BETWEEN 2111001 AND 2111100 THEN 'Ring' WHEN ObjectNumber BETWEEN 2131001 AND 
                         2141100 THEN 'Shell' WHEN d .Majorgroup = 'JClub' THEN 'JClub' WHEN d .Familygroup = 'JPops' THEN 'Jpops' END AS Category, v.itemname, v.Transtype, v.CheckID, v.rvctype AS rvc_type
FROM            dbo.v_salesdetails AS v LEFT OUTER JOIN
                         dbo.dts_object AS d ON v.ObjectNumber = d.itemnumber
WHERE        (v.Transtype = 'Item Sale')
GO


