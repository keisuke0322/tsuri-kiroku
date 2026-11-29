SELECT cc.*,c.date FROM catch_combinations cc JOIN catches c ON c.id=cc.catch_id WHERE c.owner_id=?
{{filters}}
ORDER BY c.date DESC,c.id DESC,cc.sort_order LIMIT 51 OFFSET ?
