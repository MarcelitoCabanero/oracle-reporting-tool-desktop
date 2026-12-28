EXEC sys.sp_executesql N'
ALTER VIEW [dbo].[v_donutsold]
AS
WITH Sales AS (
    SELECT
        CAST(DetailPostingTime AS DATE) AS DateSold,
        DATEPART(HOUR, DetailPostingTime) AS HourNum,
        SUM(CASE WHEN Category = ''Ring'' THEN qty ELSE 0 END) AS RingSold,
        SUM(CASE WHEN Category = ''Shell'' THEN qty ELSE 0 END) AS ShellSold,
        CAST(ROUND(SUM(CASE WHEN Category = ''Jpops'' THEN qty ELSE 0 END), 0) AS INT) AS JpopsSold,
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
