AND cc.signature=(SELECT source.signature FROM catch_combinations source JOIN catches owner ON owner.id=source.catch_id WHERE source.id=? AND owner.owner_id=?)
