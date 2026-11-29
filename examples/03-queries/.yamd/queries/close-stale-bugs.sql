-- source="../../bugs.csv"
UPDATE bugs SET status = 'closed' WHERE status = 'open' AND days_open > 14;
