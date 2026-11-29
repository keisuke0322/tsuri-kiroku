-- name: create-spot
INSERT INTO fishing_spots (owner_id,name,latitude,longitude) VALUES (?,?,?,?)

-- name: find-matching-spot-id
SELECT id FROM fishing_spots WHERE owner_id=? AND name=? AND latitude=? AND longitude=?

-- name: find-owned-spot-id
SELECT id FROM fishing_spots WHERE id=? AND owner_id=?

-- name: list-owned-spots
SELECT id,name,latitude,longitude,favorite FROM fishing_spots WHERE owner_id=? ORDER BY favorite DESC,name,id

-- name: update-spot
UPDATE fishing_spots SET name=?,latitude=?,longitude=?,favorite=? WHERE id=? AND owner_id=?
