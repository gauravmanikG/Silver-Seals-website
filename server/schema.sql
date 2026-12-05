-- Enquiries submitted from the website "Enquiry" page
CREATE TABLE IF NOT EXISTS enquiries (
  id               SERIAL PRIMARY KEY,
  name             VARCHAR(120)  NOT NULL,
  email            VARCHAR(255)  NOT NULL,
  phone            VARCHAR(30),
  company          VARCHAR(160),
  product_interest VARCHAR(160),
  message          TEXT          NOT NULL,
  ip_address       INET,
  user_agent       VARCHAR(500),
  created_at       TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_enquiries_created_at ON enquiries (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_enquiries_email ON enquiries (email);
