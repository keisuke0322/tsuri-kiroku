(?,(SELECT c.owner_id FROM catch_photos p JOIN catches c ON c.id=p.catch_id WHERE p.object_key=? LIMIT 1),
(SELECT catch_id FROM catch_photos WHERE object_key=? LIMIT 1),?,'stored',1,?)
