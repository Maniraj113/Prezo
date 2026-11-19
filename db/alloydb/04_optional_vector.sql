-- OPTIONAL. Not needed for the demo. NOT TESTED in the build sandbox (no pgvector there).
-- Check the AlloyDB documentation for the exact extension, function and index names before running.
-- Purpose: semantic search over content_library, so cards can find the best approved item for a doctor.
CREATE EXTENSION IF NOT EXISTS vector;
ALTER TABLE content_library ADD COLUMN IF NOT EXISTS embedding vector(768);

-- Fill embeddings with the AlloyDB AI integration (check the model name and function in the docs):
-- UPDATE content_library
--    SET embedding = embedding('text-embedding-005', title || '. ' || coalesce(summary, ''))::vector
--  WHERE embedding IS NULL;

-- ScaNN index (AlloyDB). Check the docs for the current syntax:
-- CREATE EXTENSION IF NOT EXISTS alloydb_scann;
-- CREATE INDEX content_library_embedding_idx ON content_library USING scann (embedding cosine) WITH (num_leaves = 10);
