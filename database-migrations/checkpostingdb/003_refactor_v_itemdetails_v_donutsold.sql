IF OBJECT_ID(N'[dbo].[v_itemdetail]', N'V') IS NOT NULL
  DROP VIEW [dbo].[v_itemdetail];

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;

EXEC sys.sp_executesql N'
CREATE VIEW [dbo].[v_itemdetail]
AS
SELECT
  v.ObjectNumber,
  v.qty,
  v.amt,
  v.sys_datetime AS DetailPostingTime,
  v.businessdate,
  CASE
    WHEN v.ObjectNumber BETWEEN 2111001 AND 2111100 THEN ''Ring''
    WHEN v.ObjectNumber BETWEEN 2131001 AND 2141100 THEN ''Shell''
    WHEN d.Majorgroup = ''JClub'' THEN ''JClub''
    WHEN d.Familygroup = ''JPops'' THEN ''Jpops''
  END AS Category,
  v.itemname,
  v.Transtype,
  v.CheckID,
  v.rvctype AS rvc_type
FROM dbo.v_salesdetails AS v
LEFT OUTER JOIN dbo.dts_object AS d
  ON v.ObjectNumber = d.itemnumber
WHERE v.Transtype = ''Item Sale'';
';

IF OBJECT_ID(N'[dbo].[v_donutsold]', N'V') IS NOT NULL
  DROP VIEW [dbo].[v_donutsold];

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;

EXEC sys.sp_executesql N'
CREATE VIEW [dbo].[v_donutsold]
AS
WITH Sales AS (
    SELECT
        CAST(DetailPostingTime AS DATE) AS DateSold,
        DATEPART(HOUR, DetailPostingTime) AS HourNum,
        SUM(CASE WHEN Category = ''Ring''  THEN qty ELSE 0 END) AS RingSold,
        SUM
(CASE WHEN Category = ''Shell'' THEN qty ELSE 0 END) AS ShellSold,
        CAST(
            ROUND(
                SUM(CASE WHEN Category = ''Jpops'' THEN qty ELSE 0 END) * 24.0 * 7 / 35
            , 0) AS INT
        ) AS JpopsSold,
        SUM(CASE WHEN Category = ''JClub'' THEN qty ELSE 0 END) AS jclubsold
    FROM dbo.v_itemdetail
    WHERE (rvc_type <> ''FOC Waste'')
    GROUP BY CAST(DetailPostingTime AS DATE), DATEPART(HOUR, DetailPostingTime)
    HAVING (SUM(qty) > 0)
)
SELECT TOP (100) PERCENT
    CASE
        WHEN s.HourNum = 0 THEN ''12:00 AM – 01:00 AM''
        WHEN s.HourNum < 12 THEN FORMAT(s.HourNum, ''00'') + '':00 AM – '' + FORMAT(s.HourNum + 1, ''00'') + '':00 AM''
        WHEN s.HourNum = 12 THEN ''12:00 NN – 01:00 PM''
        WHEN s.HourNum > 12 AND s.HourNum < 23 THEN FORMAT(s.HourNum - 12, ''00'') + '':00 PM – '' + FORMAT(s.HourNum - 11, ''00'') + '':00 PM''
        WHEN s.HourNum = 23 THEN ''11:00 PM – 12:00 AM''
    END AS HourRange,
    DateSold,
    RingSold,
    ShellSold,
    JpopsSold,
    jclubsold
FROM Sales AS s
';
