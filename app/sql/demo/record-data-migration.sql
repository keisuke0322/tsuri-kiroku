INSERT INTO data_migrations(name,owner_id) VALUES (?,?) ON CONFLICT(name) DO NOTHING
