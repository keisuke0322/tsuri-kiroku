UPDATE catches SET featured_photo_id=(SELECT id FROM catch_photos WHERE object_key=?)
WHERE id=? AND (?=1 OR featured_photo_id IS NULL)
