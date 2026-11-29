SELECT id,name,target_species AS targetSpecies,method,gear_json,favorite,retired FROM gear_sets WHERE owner_id=? ORDER BY favorite DESC,name,id
