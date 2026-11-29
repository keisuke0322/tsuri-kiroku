-- name: delete-deleting-object
DELETE FROM photo_storage_objects WHERE object_key=? AND state='deleting'

-- name: delete-photo-by-key
DELETE FROM catch_photos WHERE object_key=?

-- name: finish-inventory
UPDATE photo_storage_settings SET initialized=1 WHERE id=1 AND maintenance=0 AND inventory_cursor=?

-- name: has-unseen-inventory-object
SELECT 1 FROM photo_storage_objects WHERE state='stored' AND inventory_seen=0 LIMIT 1

-- name: inventory-object-values
(?,(SELECT c.owner_id FROM catch_photos p JOIN catches c ON c.id=p.catch_id WHERE p.object_key=? LIMIT 1),
(SELECT catch_id FROM catch_photos WHERE object_key=? LIMIT 1),?,'stored',1,?)

-- name: list-catch-object-keys
SELECT object_key FROM photo_storage_objects WHERE catch_id=? AND state!='reserved'

-- name: list-pending-deletion-keys
SELECT object_key FROM photo_storage_objects WHERE state='deleting' LIMIT 2

-- name: list-unseen-inventory-keys
SELECT object_key FROM photo_storage_objects WHERE state='stored' AND inventory_seen=0 LIMIT 10

-- name: mark-catch-photos-deleting
UPDATE catches SET photos_deleting=1 WHERE id=?

-- name: mark-object-deleting
UPDATE photo_storage_objects SET state='deleting' WHERE object_key=?

-- name: mark-upload-stored
UPDATE photo_storage_objects SET state='stored' WHERE object_key=? AND state='reserved'

-- name: read-inventory-status
SELECT initialized FROM photo_storage_settings WHERE id=1

-- name: read-owner-used-bytes
SELECT used_bytes FROM photo_storage_users WHERE owner_id=?

-- name: read-storage-settings
SELECT * FROM photo_storage_settings WHERE id=1

-- name: replace-deleted-featured-photo
UPDATE catches SET featured_photo_id=(SELECT MIN(id) FROM catch_photos WHERE catch_id=catches.id AND object_key!=?) WHERE featured_photo_id IN (SELECT id FROM catch_photos WHERE object_key=?)

-- name: reserve-upload
INSERT INTO photo_storage_objects
(object_key,owner_id,catch_id,byte_size,state,created_at) VALUES (?,?,?,?,'reserved',?)

-- name: update-inventory-cursor
UPDATE photo_storage_settings SET inventory_cursor=? WHERE id=1 AND inventory_cursor IS ? AND initialized=0

-- name: update-inventory-object
UPDATE photo_storage_objects SET byte_size=?,inventory_seen=1 WHERE object_key=? AND state='stored' AND inventory_seen=0 AND (SELECT initialized FROM photo_storage_settings WHERE id=1)=0

-- name: update-storage-limits
UPDATE photo_storage_settings SET global_limit_bytes=?,user_limit_bytes=? WHERE id=1 AND (global_limit_bytes!=? OR user_limit_bytes!=?)

-- name: upsert-inventory-objects
INSERT INTO photo_storage_objects (object_key,owner_id,catch_id,byte_size,state,inventory_seen,created_at)
VALUES {{rows}} ON CONFLICT(object_key) DO UPDATE SET byte_size=excluded.byte_size,inventory_seen=1
WHERE photo_storage_objects.state='stored' AND (SELECT initialized FROM photo_storage_settings WHERE id=1)=0
