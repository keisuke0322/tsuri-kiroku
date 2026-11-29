-- name: count-demo-catches
SELECT COUNT(*) AS count FROM catches WHERE owner_id IN ({{owners}})

-- name: create-demo-catch
INSERT INTO catches(date,location,species,count,length,memo,created_at,owner_id) SELECT ?,?,?,?,NULL,?,?,? WHERE NOT EXISTS(SELECT 1 FROM data_migrations WHERE name=?)

-- name: create-demo-fish
INSERT INTO catch_fish(catch_id,species,count,length,sort_order) SELECT id,species,count,length,0 FROM catches WHERE created_at=? AND owner_id=? AND NOT EXISTS(SELECT 1 FROM catch_fish WHERE catch_id=catches.id)

-- name: create-demo-like
INSERT INTO catch_likes(catch_id,user_id) SELECT id,? FROM catches WHERE created_at=? AND owner_id=? AND NOT EXISTS(SELECT 1 FROM data_migrations WHERE name=?) ON CONFLICT DO NOTHING

-- name: create-demo-profile
INSERT INTO profiles(user_id,display_name,bio) SELECT ?,?,? WHERE NOT EXISTS(SELECT 1 FROM data_migrations WHERE name=?) ON CONFLICT(user_id) DO NOTHING

-- name: delete-demo-catch-likes
DELETE FROM catch_likes WHERE catch_id IN (SELECT id FROM catches WHERE owner_id IN ({{owners}}))

-- name: delete-demo-catches
DELETE FROM catches WHERE owner_id IN ({{owners}})

-- name: delete-unused-demo-profile
DELETE FROM profiles WHERE user_id=? AND NOT EXISTS(SELECT 1 FROM catches WHERE owner_id=?) AND NOT EXISTS(SELECT 1 FROM catch_likes WHERE user_id=?)

-- name: find-data-migration
SELECT name FROM data_migrations WHERE name=?

-- name: list-demo-catch-ids
SELECT id FROM catches WHERE owner_id IN ({{owners}})

-- name: record-data-migration
INSERT INTO data_migrations(name,owner_id) VALUES (?,?) ON CONFLICT(name) DO NOTHING
