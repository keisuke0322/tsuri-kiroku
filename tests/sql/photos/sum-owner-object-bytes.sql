SELECT COALESCE(SUM(byte_size),0) AS n FROM photo_storage_objects WHERE owner_id=?
