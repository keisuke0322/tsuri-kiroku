UPDATE catches SET featured_photo_id=(SELECT MIN(id) FROM catch_photos WHERE catch_id=catches.id AND object_key!=?) WHERE featured_photo_id IN (SELECT id FROM catch_photos WHERE object_key=?)
