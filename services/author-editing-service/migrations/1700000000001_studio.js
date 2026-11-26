/* Content studio (A-13..A-19): items (questions and misconceptions) with versions and statuses, and a change log of every action.
   The change log has no foreign key on purpose: the record stays even if a draft is deleted. */
exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE content_items (
      id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      type              text NOT NULL CHECK (type IN ('question', 'misconception')),
      topic_slug        text NOT NULL,
      status            text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'in_review', 'sent_back', 'approved', 'rejected')),
      version           int  NOT NULL DEFAULT 1,
      data              jsonb NOT NULL,
      flags             jsonb NOT NULL DEFAULT '[]',
      rights            text NOT NULL DEFAULT 'owned' CHECK (rights IN ('owned', 'licensed', 'reference_only')),
      source_title      text,
      source_page       text,
      origin            text NOT NULL DEFAULT 'manual' CHECK (origin IN ('manual', 'excel', 'sample')),
      created_by        text NOT NULL,
      created_by_role   text NOT NULL,
      updated_by        text,
      submitted_by      text,
      submitted_at      timestamptz,
      reviewed_by       text,
      reviewed_at       timestamptz,
      review_note       text,
      published_version int,                      -- the version students see (null = not shown to students)
      published_data    jsonb,                    -- exactly what was approved for that version
      published_at      timestamptz,
      created_at        timestamptz NOT NULL DEFAULT now(),
      updated_at        timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX content_items_status ON content_items (status, type);
    CREATE INDEX content_items_topic ON content_items (topic_slug);
    CREATE INDEX content_items_creator ON content_items (created_by);
    -- One live misconception per code.
    CREATE UNIQUE INDEX content_items_mistake_code ON content_items ((data->>'code')) WHERE type = 'misconception' AND status <> 'rejected' AND data->>'code' <> '';

    CREATE TABLE item_history (
      id       bigserial PRIMARY KEY,
      item_id  uuid NOT NULL,
      at       timestamptz NOT NULL DEFAULT now(),
      by_user  text NOT NULL,
      by_role  text NOT NULL,
      action   text NOT NULL,
      version  int  NOT NULL,
      note     text,
      data     jsonb
    );
    CREATE INDEX item_history_item ON item_history (item_id, id);
  `);
};
exports.down = (pgm) => { pgm.sql('DROP TABLE IF EXISTS item_history, content_items;'); };
