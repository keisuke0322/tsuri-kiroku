SELECT name FROM pragma_table_info('catches') WHERE name IN ('guest_public','method') UNION ALL SELECT name FROM sqlite_master WHERE name='idx_catches_guest_date'
