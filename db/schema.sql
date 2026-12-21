CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(10) NOT NULL CHECK (char_length(name) BETWEEN 5 AND 10),
  email TEXT NOT NULL UNIQUE,
  display_email TEXT CHECK (display_email IS NULL OR display_email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  profile_pic TEXT,
  bio VARCHAR(199),
  password TEXT NOT NULL,
  exp INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id UUID REFERENCES users(id) ON DELETE SET NULL,
  title VARCHAR(19),
  content VARCHAR(999),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  content VARCHAR(199) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE friendships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  receiver_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status VARCHAR(10) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
  game_state JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (sender_id <> receiver_id)
);

CREATE TABLE messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id UUID REFERENCES users(id) ON DELETE SET NULL,
  receiver_id UUID REFERENCES users(id) ON DELETE SET NULL,
  content VARCHAR(500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE random_battles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id TEXT NOT NULL UNIQUE,
  participant_one_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  participant_two_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_state JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (participant_one_id <> participant_two_id)
);

CREATE INDEX posts_author_created_idx ON posts(author_id, created_at DESC);
CREATE INDEX comments_post_created_idx ON comments(post_id, created_at);
CREATE INDEX friendships_sender_receiver_idx ON friendships(sender_id, receiver_id);
CREATE INDEX friendships_receiver_status_idx ON friendships(receiver_id, status);
CREATE INDEX messages_conversation_created_idx ON messages(sender_id, receiver_id, created_at);
CREATE INDEX messages_reverse_conversation_created_idx ON messages(receiver_id, sender_id, created_at);

CREATE UNIQUE INDEX friendships_active_pair_idx
ON friendships (LEAST(sender_id, receiver_id), GREATEST(sender_id, receiver_id))
WHERE status IN ('pending', 'accepted');
