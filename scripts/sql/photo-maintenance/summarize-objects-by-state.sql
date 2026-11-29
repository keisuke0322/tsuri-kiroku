SELECT state,COUNT(*) objects,SUM(byte_size) bytes FROM photo_storage_objects GROUP BY state
