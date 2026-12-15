-- Enquiries submitted from the website "Enquiry" page
CREATE TABLE IF NOT EXISTS enquiries (
  id               SERIAL PRIMARY KEY,
  name             VARCHAR(120)  NOT NULL,
  email            VARCHAR(255)  NOT NULL,
  phone            VARCHAR(30),
  company          VARCHAR(160),
  oem_number       VARCHAR(100),
  product_interest VARCHAR(160),
  message          TEXT          NOT NULL,
  ip_address       INET,
  user_agent       VARCHAR(500),
  created_at       TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

-- added after the first release: tables created earlier get the column here
ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS oem_number VARCHAR(100);

-- email to sales: when it went out, how many tries, and the last error (retried until sent)
ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS email_sent_at  TIMESTAMPTZ;
ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS email_attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS email_error    VARCHAR(500);

CREATE INDEX IF NOT EXISTS idx_enquiries_created_at ON enquiries (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_enquiries_email ON enquiries (email);
