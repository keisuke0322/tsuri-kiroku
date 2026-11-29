AND EXISTS (SELECT 1 FROM json_each(cc.species_json) s WHERE s.value=?)
