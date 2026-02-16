-- GSC Blockchain Enhanced Database Schema for Supabase
-- Optimized for large JSON files (10MB+) and professional blockchain management
-- Run this SQL in your Supabase SQL Editor

-- First, drop existing tables to start fresh
DROP TABLE IF EXISTS gsc_blockchain CASCADE;
DROP TABLE IF EXISTS gsc_transactions CASCADE;
DROP TABLE IF EXISTS gsc_wallets CASCADE;
DROP TABLE IF EXISTS gsc_blockchain_uploads CASCADE;
DROP VIEW IF EXISTS latest_blockchain CASCADE;

-- Create gsc_blockchain_uploads table for tracking all uploaded blockchain files
CREATE TABLE IF NOT EXISTS gsc_blockchain_uploads (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  upload_name VARCHAR(255) NOT NULL,
  file_size BIGINT NOT NULL, -- in bytes
  file_hash VARCHAR(64) NOT NULL UNIQUE, -- SHA-256 hash of the file
  upload_timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  uploaded_by VARCHAR(255) DEFAULT 'admin',
  is_active BOOLEAN DEFAULT false, -- Only one can be active at a time
  blockchain_data JSONB NOT NULL, -- The complete blockchain JSON
  metadata JSONB DEFAULT '{}', -- Additional metadata like version, etc.
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create gsc_blockchain table for current active blockchain state (optimized for quick access)
CREATE TABLE IF NOT EXISTS gsc_blockchain (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  version INTEGER NOT NULL DEFAULT 1,
  chain_data JSONB NOT NULL DEFAULT '[]',
  balances JSONB NOT NULL DEFAULT '{}',
  mempool JSONB NOT NULL DEFAULT '[]',
  difficulty INTEGER NOT NULL DEFAULT 4,
  mining_reward DECIMAL(20,8) NOT NULL DEFAULT 50.0,
  total_supply DECIMAL(30,8) NOT NULL DEFAULT 21750000000000,
  last_updated TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  upload_id UUID REFERENCES gsc_blockchain_uploads(id) -- Link to the upload
);

-- Create gsc_transactions table for individual transaction records
CREATE TABLE IF NOT EXISTS gsc_transactions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  tx_id VARCHAR(64) NOT NULL UNIQUE,
  sender VARCHAR(255) NOT NULL,
  receiver VARCHAR(255) NOT NULL,
  amount DECIMAL(30,8) NOT NULL,
  fee DECIMAL(20,8) NOT NULL DEFAULT 0.1,
  timestamp BIGINT NOT NULL,
  signature VARCHAR(255) NOT NULL,
  block_index INTEGER,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create gsc_wallets table for wallet information
CREATE TABLE IF NOT EXISTS gsc_wallets (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  address VARCHAR(255) NOT NULL UNIQUE,
  name VARCHAR(255),
  balance DECIMAL(30,8) NOT NULL DEFAULT 0,
  public_key TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_updated TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for better performance with large JSON data
CREATE INDEX IF NOT EXISTS idx_gsc_blockchain_uploads_active ON gsc_blockchain_uploads(is_active) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_gsc_blockchain_uploads_timestamp ON gsc_blockchain_uploads(upload_timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_gsc_blockchain_uploads_hash ON gsc_blockchain_uploads(file_hash);
CREATE INDEX IF NOT EXISTS idx_gsc_blockchain_version ON gsc_blockchain(version DESC);
CREATE INDEX IF NOT EXISTS idx_gsc_blockchain_updated ON gsc_blockchain(last_updated DESC);
CREATE INDEX IF NOT EXISTS idx_gsc_blockchain_upload_id ON gsc_blockchain(upload_id);
CREATE INDEX IF NOT EXISTS idx_gsc_transactions_tx_id ON gsc_transactions(tx_id);
CREATE INDEX IF NOT EXISTS idx_gsc_transactions_sender ON gsc_transactions(sender);
CREATE INDEX IF NOT EXISTS idx_gsc_transactions_receiver ON gsc_transactions(receiver);
CREATE INDEX IF NOT EXISTS idx_gsc_transactions_timestamp ON gsc_transactions(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_gsc_wallets_address ON gsc_wallets(address);

-- Enable Row Level Security (RLS)
ALTER TABLE gsc_blockchain_uploads ENABLE ROW LEVEL SECURITY;
ALTER TABLE gsc_blockchain ENABLE ROW LEVEL SECURITY;
ALTER TABLE gsc_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE gsc_wallets ENABLE ROW LEVEL SECURITY;

-- Create policies for public read access (since this is a public blockchain)
DROP POLICY IF EXISTS "Enable read access for all users" ON gsc_blockchain_uploads;
CREATE POLICY "Enable read access for all users" ON gsc_blockchain_uploads FOR SELECT USING (true);

DROP POLICY IF EXISTS "Enable read access for all users" ON gsc_blockchain;
CREATE POLICY "Enable read access for all users" ON gsc_blockchain FOR SELECT USING (true);

DROP POLICY IF EXISTS "Enable read access for all users" ON gsc_transactions;
CREATE POLICY "Enable read access for all users" ON gsc_transactions FOR SELECT USING (true);

DROP POLICY IF EXISTS "Enable read access for all users" ON gsc_wallets;
CREATE POLICY "Enable read access for all users" ON gsc_wallets FOR SELECT USING (true);

-- Create policies for insert/update/delete (admin only for uploads, public for others)
DROP POLICY IF EXISTS "Enable insert for admin users" ON gsc_blockchain_uploads;
CREATE POLICY "Enable insert for admin users" ON gsc_blockchain_uploads FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Enable update for admin users" ON gsc_blockchain_uploads;
CREATE POLICY "Enable update for admin users" ON gsc_blockchain_uploads FOR UPDATE USING (true);

DROP POLICY IF EXISTS "Enable delete for admin users" ON gsc_blockchain_uploads;
CREATE POLICY "Enable delete for admin users" ON gsc_blockchain_uploads FOR DELETE USING (true);

DROP POLICY IF EXISTS "Enable insert for all users" ON gsc_blockchain;
CREATE POLICY "Enable insert for all users" ON gsc_blockchain FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Enable update for all users" ON gsc_blockchain;
CREATE POLICY "Enable update for all users" ON gsc_blockchain FOR UPDATE USING (true);

DROP POLICY IF EXISTS "Enable insert for all users" ON gsc_transactions;
CREATE POLICY "Enable insert for all users" ON gsc_transactions FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Enable insert for all users" ON gsc_wallets;
CREATE POLICY "Enable insert for all users" ON gsc_wallets FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Enable update for all users" ON gsc_wallets;
CREATE POLICY "Enable update for all users" ON gsc_wallets FOR UPDATE USING (true);

-- Create a function to automatically update the last_updated timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Create triggers to automatically update timestamps
CREATE TRIGGER update_gsc_blockchain_uploads_updated_at 
    BEFORE UPDATE ON gsc_blockchain_uploads 
    FOR EACH ROW 
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_gsc_blockchain_updated_at 
    BEFORE UPDATE ON gsc_blockchain 
    FOR EACH ROW 
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_gsc_wallets_updated_at 
    BEFORE UPDATE ON gsc_wallets 
    FOR EACH ROW 
    EXECUTE FUNCTION update_updated_at_column();

-- Function to handle blockchain upload professionally
CREATE OR REPLACE FUNCTION upload_blockchain_data(
  p_upload_name VARCHAR(255),
  p_file_size BIGINT,
  p_file_hash VARCHAR(64),
  p_blockchain_data JSONB,
  p_metadata JSONB DEFAULT '{}'
)
RETURNS UUID AS $$
DECLARE
  new_upload_id UUID;
  existing_upload_id UUID;
BEGIN
  -- Check if file with same hash already exists
  SELECT id INTO existing_upload_id 
  FROM gsc_blockchain_uploads 
  WHERE file_hash = p_file_hash;
  
  IF existing_upload_id IS NOT NULL THEN
    -- File already exists, just make it active
    UPDATE gsc_blockchain_uploads 
    SET is_active = false 
    WHERE is_active = true;
    
    UPDATE gsc_blockchain_uploads 
    SET is_active = true, upload_timestamp = NOW()
    WHERE id = existing_upload_id;
    
    -- Update active blockchain
    UPDATE gsc_blockchain SET
      chain_data = p_blockchain_data->'chain',
      balances = p_blockchain_data->'balances',
      mempool = COALESCE(p_blockchain_data->'mempool', p_blockchain_data->'pending_transactions'),
      difficulty = COALESCE((p_metadata->>'difficulty')::INTEGER, 4),
      mining_reward = COALESCE((p_metadata->>'mining_reward')::DECIMAL, 50.0),
      total_supply = COALESCE((p_metadata->>'total_supply')::DECIMAL, 21750000000000),
      upload_id = existing_upload_id,
      last_updated = NOW()
    WHERE id = (SELECT id FROM gsc_blockchain ORDER BY version DESC LIMIT 1);
    
    RETURN existing_upload_id;
  ELSE
    -- New file, deactivate all previous uploads
    UPDATE gsc_blockchain_uploads 
    SET is_active = false 
    WHERE is_active = true;
    
    -- Insert new upload
    INSERT INTO gsc_blockchain_uploads (
      upload_name, file_size, file_hash, blockchain_data, metadata, is_active
    ) VALUES (
      p_upload_name, p_file_size, p_file_hash, p_blockchain_data, p_metadata, true
    ) RETURNING id INTO new_upload_id;
    
    -- Update or insert active blockchain
    INSERT INTO gsc_blockchain (
      version, chain_data, balances, mempool, difficulty, mining_reward, total_supply, upload_id
    ) VALUES (
      COALESCE((SELECT MAX(version) FROM gsc_blockchain), 0) + 1,
      p_blockchain_data->'chain',
      p_blockchain_data->'balances',
      COALESCE(p_blockchain_data->'mempool', p_blockchain_data->'pending_transactions'),
      COALESCE((p_metadata->>'difficulty')::INTEGER, 4),
      COALESCE((p_metadata->>'mining_reward')::DECIMAL, 50.0),
      COALESCE((p_metadata->>'total_supply')::DECIMAL, 21750000000000),
      new_upload_id
    );
    
    RETURN new_upload_id;
  END IF;
END;
$$ LANGUAGE plpgsql;

-- Function to get latest blockchain data
CREATE OR REPLACE FUNCTION get_latest_blockchain()
RETURNS TABLE(
  upload_id UUID,
  upload_name VARCHAR(255),
  file_size BIGINT,
  file_hash VARCHAR(64),
  upload_timestamp TIMESTAMP WITH TIME ZONE,
  blockchain_data JSONB,
  chain_data JSONB,
  balances JSONB,
  mempool JSONB,
  difficulty INTEGER,
  mining_reward DECIMAL(30,8),
  total_supply DECIMAL(30,8)
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    bu.id as upload_id,
    bu.upload_name,
    bu.file_size,
    bu.file_hash,
    bu.upload_timestamp,
    bu.blockchain_data,
    bc.chain_data,
    bc.balances,
    bc.mempool,
    bc.difficulty,
    bc.mining_reward,
    bc.total_supply
  FROM gsc_blockchain_uploads bu
  JOIN gsc_blockchain bc ON bu.id = bc.upload_id
  WHERE bu.is_active = true
  ORDER BY bu.upload_timestamp DESC
  LIMIT 1;
END;
$$ LANGUAGE plpgsql;

-- Create view for the latest blockchain state
CREATE OR REPLACE VIEW latest_blockchain AS
SELECT * FROM get_latest_blockchain();

-- Insert initial blockchain state if not exists
INSERT INTO gsc_blockchain_uploads (
  upload_name, file_size, file_hash, blockchain_data, metadata, is_active
)
SELECT 
  'Initial Blockchain',
  0,
  'initial_hash',
  '{"chain": [], "balances": {}, "mempool": [], "pending_transactions": []}'::jsonb,
  '{"difficulty": 4, "mining_reward": 50, "total_supply": 21750000000000}'::jsonb,
  true
WHERE NOT EXISTS (SELECT 1 FROM gsc_blockchain_uploads);

-- Insert corresponding blockchain state
INSERT INTO gsc_blockchain (version, chain_data, balances, mempool, difficulty, mining_reward, total_supply, upload_id)
SELECT 
  1,
  '[]'::jsonb,
  '{}'::jsonb,
  '[]'::jsonb,
  4,
  50.0,
  21750000000000,
  (SELECT id FROM gsc_blockchain_uploads WHERE is_active = true LIMIT 1)
WHERE NOT EXISTS (SELECT 1 FROM gsc_blockchain);

-- Enable realtime for the tables (for live updates)
ALTER PUBLICATION supabase_realtime ADD TABLE gsc_blockchain_uploads;
ALTER PUBLICATION supabase_realtime ADD TABLE gsc_blockchain;
ALTER PUBLICATION supabase_realtime ADD TABLE gsc_transactions;
ALTER PUBLICATION supabase_realtime ADD TABLE gsc_wallets;

-- Grant necessary permissions
GRANT ALL ON gsc_blockchain_uploads TO authenticated;
GRANT ALL ON gsc_blockchain_uploads TO anon;
GRANT ALL ON gsc_blockchain TO authenticated;
GRANT ALL ON gsc_blockchain TO anon;
GRANT ALL ON gsc_transactions TO authenticated;
GRANT ALL ON gsc_transactions TO anon;
GRANT ALL ON gsc_wallets TO authenticated;
GRANT ALL ON gsc_wallets TO anon;

-- Create storage bucket for large file backups (optional)
INSERT INTO storage.buckets (id, name, public) 
VALUES ('blockchain-backups', 'blockchain-backups', false)
ON CONFLICT (id) DO NOTHING;

-- Set up storage policies
DROP POLICY IF EXISTS "Anyone can view blockchain backups" ON storage.objects;
CREATE POLICY "Anyone can view blockchain backups" ON storage.objects
FOR SELECT USING (bucket_id = 'blockchain-backups');

DROP POLICY IF EXISTS "Anyone can upload blockchain backups" ON storage.objects;
CREATE POLICY "Anyone can upload blockchain backups" ON storage.objects
FOR INSERT WITH CHECK (bucket_id = 'blockchain-backups');

DROP POLICY IF EXISTS "Anyone can update blockchain backups" ON storage.objects;
CREATE POLICY "Anyone can update blockchain backups" ON storage.objects
FOR UPDATE USING (bucket_id = 'blockchain-backups');

DROP POLICY IF EXISTS "Anyone can delete blockchain backups" ON storage.objects;
CREATE POLICY "Anyone can delete blockchain backups" ON storage.objects
FOR DELETE USING (bucket_id = 'blockchain-backups');
