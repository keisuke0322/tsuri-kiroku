INSERT INTO catches(date,location,species,count,length,memo,created_at,owner_id) SELECT ?,?,?,?,NULL,?,?,? WHERE NOT EXISTS(SELECT 1 FROM data_migrations WHERE name=?)
