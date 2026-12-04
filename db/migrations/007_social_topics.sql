ALTER TABLE posts DROP CONSTRAINT posts_topic_check;
ALTER TABLE posts ADD CONSTRAINT posts_topic_check CHECK(topic IN ('coding','careers','design','science','finance','life','arts'));
