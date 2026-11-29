-- name: delete-catch
DELETE FROM catches WHERE id=? AND owner_id=?

-- name: delete-catch-fish
DELETE FROM catch_fish WHERE catch_id=?

-- name: delete-catch-likes
DELETE FROM catch_likes WHERE catch_id=?

-- name: delete-catch-photos
DELETE FROM catch_photos WHERE catch_id=?

-- name: delete-catch-position
DELETE FROM catch_positions WHERE catch_id=?

-- name: delete-user-catch-like
DELETE FROM catch_likes WHERE catch_id=? AND user_id=?

-- name: find-catch-coordinates
SELECT latitude,longitude FROM catch_positions WHERE catch_id=?

-- name: find-catch-fish-id
SELECT id FROM catch_fish WHERE catch_id=? AND species=?

-- name: find-catch-owner
SELECT owner_id FROM catches WHERE id=?

-- name: find-catch-photo-key
SELECT object_key FROM catch_photos WHERE id=? AND catch_id=?

-- name: find-featured-photo-id
SELECT featured_photo_id AS id FROM catches WHERE id=?

-- name: find-location-visibility
SELECT location_visibility FROM catches WHERE id=?

-- name: find-owned-catch-id
SELECT id FROM catches WHERE id=? AND owner_id IS NOT NULL

-- name: find-photo-for-serving
SELECT object_key,content_type FROM catch_photos WHERE id=?

-- name: get-catch-like-status
SELECT COUNT(*) AS likeCount,EXISTS(SELECT 1 FROM catch_likes WHERE catch_id=? AND user_id=?) AS liked FROM catch_likes WHERE catch_id=?

-- name: insert-catch
INSERT INTO catches (date,location,species,count,length,memo,created_at,owner_id,location_visibility,public_latitude,public_longitude) VALUES (?,?,?,?,?,?,?,?,?,?,?)

-- name: insert-catch-fish
INSERT INTO catch_fish (catch_id,species,count,length,sort_order) VALUES (?,?,?,?,?)

-- name: insert-catch-like
INSERT INTO catch_likes (catch_id,user_id) VALUES (?,?) ON CONFLICT(catch_id,user_id) DO NOTHING

-- name: insert-catch-photo
INSERT INTO catch_photos (catch_id,object_key,content_type,created_at,species) VALUES (?,?,?,?,?)

-- name: list-all-catch-combinations
SELECT * FROM catch_combinations ORDER BY catch_id,sort_order

-- name: list-all-catch-fish
SELECT id,catch_id,species,count,length,sort_order FROM catch_fish ORDER BY catch_id,sort_order,id

-- name: list-all-catch-photos
SELECT id,catch_id,species FROM catch_photos ORDER BY id

-- name: list-catch-combinations
SELECT * FROM catch_combinations WHERE catch_id=? ORDER BY sort_order

-- name: list-catch-photos
SELECT id,species FROM catch_photos WHERE catch_id=? ORDER BY id

-- name: list-catches-with-likes
SELECT c.*,p.display_name AS authorName,
(SELECT COUNT(*) FROM catch_likes l WHERE l.catch_id=c.id) AS likeCount,
EXISTS(SELECT 1 FROM catch_likes l WHERE l.catch_id=c.id AND l.user_id=?) AS liked
FROM catches c JOIN profiles p ON p.user_id=c.owner_id ORDER BY c.date DESC,c.id DESC

-- name: list-visible-catch-positions
SELECT cp.* FROM catch_positions cp JOIN catches c ON c.id=cp.catch_id WHERE c.owner_id=? OR c.location_visibility='exact'

-- name: set-uploaded-featured-photo
UPDATE catches SET featured_photo_id=(SELECT id FROM catch_photos WHERE object_key=?)
WHERE id=? AND (?=1 OR featured_photo_id IS NULL)

-- name: update-catch
UPDATE catches SET date=?,location=?,species=?,count=?,length=?,memo=?,featured_photo_id=? WHERE id=? AND owner_id=?

-- name: update-location-visibility
UPDATE catches SET location_visibility=?,public_latitude=?,public_longitude=? WHERE id=?

-- name: update-photo-species
UPDATE catch_photos SET species=? WHERE id=? AND catch_id=?

-- name: upsert-catch-position
INSERT INTO catch_positions (catch_id,spot_id,latitude,longitude,source) VALUES (?,?,?,?,?) ON CONFLICT(catch_id) DO UPDATE SET spot_id=excluded.spot_id,latitude=excluded.latitude,longitude=excluded.longitude,source=excluded.source
