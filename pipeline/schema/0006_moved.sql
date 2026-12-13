-- Terms whose id changed when a data fix changed their English headword: /term/{old_id}
-- redirects to new_id, so saved and shared links keep working. Written by pipeline/build_sql.py.
CREATE TABLE moved (
  old_id INTEGER PRIMARY KEY,
  new_id INTEGER NOT NULL
);
