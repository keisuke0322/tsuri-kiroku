SELECT cp.* FROM catch_positions cp JOIN catches c ON c.id=cp.catch_id WHERE c.owner_id=? OR c.location_visibility='exact'
