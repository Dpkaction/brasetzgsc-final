import { supabase } from '@/lib/supabase';
import { toast } from '@/hooks/use-toast';

export interface BlockchainUpload {
  id: string;
  upload_name: string;
  file_size: number;
  file_hash: string;
  upload_timestamp: string;
  uploaded_by: string;
  is_active: boolean;
  blockchain_data: any;
  metadata: any;
  created_at: string;
  updated_at: string;
}

export interface CombinedBlockchain {
  chain: any[];
  balances: { [key: string]: number };
  mempool: any[];
  pending_transactions: any[];
  difficulty: number;
  mining_reward: number;
  total_supply: number;
  source_files: string[];
  total_blocks: number;
  last_updated: string;
}

export class MultiBlockchainService {
  private isOnline = true;
  private uploadHistory: BlockchainUpload[] = [];
  private combinedBlockchain: CombinedBlockchain | null = null;

  constructor() {
    this.checkConnection();
    this.setupRealtimeListener();
    this.loadUploadHistory();
  }

  // Setup real-time listener for blockchain updates
  private setupRealtimeListener() {
    try {
      const channel = supabase
        .channel('multi-blockchain-updates')
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'gsc_blockchain_uploads'
          },
          (payload) => {
            console.log('📡 Multi-blockchain update received:', payload);
            this.handleRealtimeUpdate(payload);
          }
        )
        .subscribe();

      console.log('✅ Multi-blockchain real-time listener setup complete');
    } catch (error) {
      console.warn('Failed to setup multi-blockchain real-time listener:', error);
    }
  }

  // Handle real-time updates
  private async handleRealtimeUpdate(payload: any) {
    if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
      await this.loadUploadHistory();
      await this.combineAllActiveBlockchains();
      
      if (this.combinedBlockchain) {
        // Update local storage with combined blockchain data
        localStorage.setItem('gsc_blockchain_data', JSON.stringify(this.combinedBlockchain));
        
        toast({
          title: "Blockchain Updated",
          description: `Combined blockchain updated from ${this.combinedBlockchain.source_files.length} active files`,
        });

        // Reload page to refresh blockchain service
        setTimeout(() => {
          window.location.reload();
        }, 2000);
      }
    }
  }

  // Validate blockchain alignment with existing active blockchains
  private validateBlockchainAlignment(newBlockchainData: any, existingUploads: BlockchainUpload[]): { 
    isAligned: boolean; 
    errors: string[]; 
    suggestedStartIndex: number;
    warnings: string[];
  } {
    const errors: string[] = [];
    const warnings: string[] = [];
    let suggestedStartIndex = 0;

    try {
      // Get the combined blockchain from existing active uploads
      const existingActiveUploads = existingUploads.filter(upload => upload.is_active);
      
      if (existingActiveUploads.length > 0) {
        // Sort by upload timestamp to maintain order
        existingActiveUploads.sort((a, b) => new Date(a.upload_timestamp).getTime() - new Date(b.upload_timestamp).getTime());
        
        // Calculate the total blocks in existing active blockchains
        let totalExistingBlocks = 0;
        let lastBlockHash = null;
        let lastBlockTimestamp = 0;
        
        for (const upload of existingActiveUploads) {
          const chain = upload.blockchain_data?.chain || [];
          totalExistingBlocks += chain.length;
          
          if (chain.length > 0) {
            const lastBlock = chain[chain.length - 1];
            if (lastBlock && lastBlock.hash) {
              lastBlockHash = lastBlock.hash;
              lastBlockTimestamp = lastBlock.timestamp || 0;
            }
          }
        }
        
        suggestedStartIndex = totalExistingBlocks;
        
        // Validate the new blockchain
        if (!newBlockchainData.chain || !Array.isArray(newBlockchainData.chain)) {
          errors.push("Missing or invalid 'chain' array");
          return { isAligned: false, errors, suggestedStartIndex, warnings };
        }

        const newChain = newBlockchainData.chain;
        
        // Check if new blockchain starts with correct index
        const firstNewBlock = newChain[0];
        if (firstNewBlock) {
          if (firstNewBlock.index !== 0) {
            // New blockchain should start with index 0, will be reindexed during combination
            warnings.push(`New blockchain starts with index ${firstNewBlock.index}. It will be reindexed to start from ${suggestedStartIndex} during combination.`);
          }
          
          // Check if first block has correct previous hash
          if (suggestedStartIndex === 0) {
            // This is the first blockchain - should have previousHash as "0" or null
            if (firstNewBlock.previousHash && firstNewBlock.previousHash !== "0" && firstNewBlock.previousHash !== null) {
              errors.push("First blockchain must start with previousHash as '0' or null");
            }
          } else {
            // This is a continuation - should be able to link to existing blockchain
            if (lastBlockHash) {
              if (firstNewBlock.previousHash && firstNewBlock.previousHash !== lastBlockHash) {
                warnings.push(`First block's previousHash (${firstNewBlock.previousHash?.substring(0, 10)}...) doesn't match last block's hash (${lastBlockHash.substring(0, 10)}...). This will be corrected during combination.`);
              }
            }
          }
          
          // Check timestamp continuity
          if (firstNewBlock.timestamp && lastBlockTimestamp) {
            if (firstNewBlock.timestamp <= lastBlockTimestamp) {
              warnings.push(`New blockchain timestamp (${firstNewBlock.timestamp}) is not after the last block timestamp (${lastBlockTimestamp}). Consider updating timestamps.`);
            }
          }
        }
        
      } else {
        // No existing blockchains - this is the first one
        warnings.push("This will be the first blockchain in the system.");
      }
      
    } catch (error) {
      errors.push(`Alignment validation error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }

    return {
      isAligned: errors.length === 0,
      errors,
      suggestedStartIndex,
      warnings
    };
  }

  // Validate blockchain integrity
  private validateBlockchainIntegrity(blockchainData: any): { isValid: boolean; errors: string[] } {
    const errors: string[] = [];

    try {
      // Check if chain exists and is an array
      if (!blockchainData.chain || !Array.isArray(blockchainData.chain)) {
        errors.push("Missing or invalid 'chain' array");
        return { isValid: false, errors };
      }

      const chain = blockchainData.chain;

      // Check if chain is empty
      if (chain.length === 0) {
        errors.push("Blockchain chain is empty");
        return { isValid: false, errors };
      }

      // Validate each block
      for (let i = 0; i < chain.length; i++) {
        const block = chain[i];
        
        // Check if block has required fields
        if (!block || typeof block !== 'object') {
          errors.push(`Block at index ${i}: Invalid block structure`);
          continue;
        }

        // Check block index
        if (block.index === undefined || block.index === null) {
          errors.push(`Block at index ${i}: Missing block index`);
        } else if (typeof block.index !== 'number' || block.index !== i) {
          errors.push(`Block at index ${i}: Index mismatch. Expected ${i}, got ${block.index}`);
        }

        // Check previous hash
        if (i === 0) {
          // Genesis block should have previousHash as "0" or null
          if (block.previousHash && block.previousHash !== "0" && block.previousHash !== null) {
            errors.push(`Genesis block at index 0: Invalid previous hash. Should be "0" or null`);
          }
        } else {
          // Other blocks should have valid previous hash
          if (!block.previousHash) {
            errors.push(`Block at index ${i}: Missing previous hash`);
          } else if (typeof block.previousHash !== 'string') {
            errors.push(`Block at index ${i}: Invalid previous hash format`);
          } else {
            // Check if previous hash matches the hash of the previous block
            const previousBlock = chain[i - 1];
            if (previousBlock && previousBlock.hash) {
              if (block.previousHash !== previousBlock.hash) {
                errors.push(`Block at index ${i}: Previous hash mismatch. Chain is broken`);
              }
            }
          }
        }

        // Check block hash
        if (!block.hash) {
          errors.push(`Block at index ${i}: Missing block hash`);
        } else if (typeof block.hash !== 'string') {
          errors.push(`Block at index ${i}: Invalid block hash format`);
        }

        // Check timestamp
        if (!block.timestamp) {
          errors.push(`Block at index ${i}: Missing timestamp`);
        } else if (typeof block.timestamp !== 'number') {
          errors.push(`Block at index ${i}: Invalid timestamp format`);
        }

        // Check transactions
        if (block.transactions && !Array.isArray(block.transactions)) {
          errors.push(`Block at index ${i}: Invalid transactions format. Should be array`);
        }

        // Check nonce
        if (block.nonce !== undefined && typeof block.nonce !== 'number') {
          errors.push(`Block at index ${i}: Invalid nonce format`);
        }
      }

      // Check balances object
      if (!blockchainData.balances || typeof blockchainData.balances !== 'object') {
        errors.push("Missing or invalid 'balances' object");
      } else {
        // Validate balance values are numbers
        for (const [address, balance] of Object.entries(blockchainData.balances)) {
          if (typeof balance !== 'number' || isNaN(balance)) {
            errors.push(`Invalid balance for address ${address}: ${balance}`);
          }
        }
      }

      // Validate mempool if present
      if (blockchainData.mempool && !Array.isArray(blockchainData.mempool)) {
        errors.push("Invalid 'mempool' format. Should be array");
      }

      // Validate pending transactions if present
      if (blockchainData.pending_transactions && !Array.isArray(blockchainData.pending_transactions)) {
        errors.push("Invalid 'pending_transactions' format. Should be array");
      }

    } catch (error) {
      errors.push(`Validation error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }

    return {
      isValid: errors.length === 0,
      errors
    };
  }
  private async calculateHash(data: string): Promise<string> {
    const encoder = new TextEncoder();
    const dataBuffer = encoder.encode(data);
    const hashBuffer = await crypto.subtle.digest('SHA-256', dataBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  }

  // Simple upload blockchain data (no complex validation)
  async uploadBlockchain(
    blockchainData: any, 
    uploadName: string = `Blockchain_${new Date().toISOString().split('T')[0]}`
  ): Promise<boolean> {
    console.log('🔄 Starting blockchain upload...');
    console.log('Upload name:', uploadName);
    console.log('Service online status:', this.isOnline);
    
    if (!this.isOnline) {
      console.warn('Cannot upload blockchain: offline');
      toast({
        title: "Upload Failed",
        description: "No connection to Supabase server",
        variant: "destructive",
      });
      return false;
    }

    try {
      // Simple validation - just check if it's valid JSON
      if (!blockchainData || typeof blockchainData !== 'object') {
        console.error('Invalid blockchain data:', blockchainData);
        toast({
          title: "Upload Failed",
          description: "Invalid JSON data",
          variant: "destructive",
        });
        return false;
      }

      // Calculate file size and hash
      const dataString = JSON.stringify(blockchainData);
      const fileSize = new Blob([dataString]).size;
      const fileHash = await this.calculateHash(dataString);
      
      console.log('File details:', {
        name: uploadName,
        size: fileSize,
        hash: fileHash.substring(0, 16) + '...'
      });

      // Prepare metadata
      const metadata = {
        difficulty: blockchainData.difficulty || 4,
        mining_reward: blockchainData.mining_reward || 50,
        total_supply: blockchainData.total_supply || 21750000000000,
        upload_source: 'admin_panel',
        original_filename: uploadName
      };

      console.log(`📤 Uploading blockchain: ${uploadName} (${(fileSize / 1024 / 1024).toFixed(2)} MB)`);

      // Check if file already exists
      console.log('🔍 Checking for existing file with hash:', fileHash.substring(0, 16) + '...');
      const { data: existingUpload, error: existingError } = await supabase
        .from('gsc_blockchain_uploads')
        .select('*')
        .eq('file_hash', fileHash)
        .single();

      if (existingError && existingError.code !== 'PGRST116') {
        console.error('Error checking existing upload:', existingError);
      }

      if (existingUpload) {
        console.log('File already exists:', existingUpload.upload_name);
        toast({
          title: "File Already Exists",
          description: "This blockchain file has already been uploaded",
          variant: "destructive",
        });
        return false;
      }

      // Insert new upload
      console.log('📤 Inserting new upload into database...');
      const insertData = {
        upload_name: uploadName,
        file_size: fileSize,
        file_hash: fileHash,
        blockchain_data: blockchainData,
        metadata: metadata,
        is_active: true,
        uploaded_by: 'admin'
      };
      
      console.log('Insert data:', {
        ...insertData,
        blockchain_data: '[BLOCKCHAIN_DATA]',
        file_hash: fileHash.substring(0, 16) + '...'
      });
      
      const { data, error } = await supabase
        .from('gsc_blockchain_uploads')
        .insert(insertData)
        .select()
        .single();

      if (error) {
        console.error('Failed to upload blockchain:', error);
        console.error('Error details:', {
          message: error.message,
          details: error.details,
          hint: error.hint,
          code: error.code
        });
        toast({
          title: "Upload Failed",
          description: error.message,
          variant: "destructive",
        });
        return false;
      }

      console.log('✅ Blockchain uploaded successfully:', data);
      
      toast({
        title: "Upload Successful",
        description: `Blockchain "${uploadName}" uploaded successfully.`,
      });

      // Refresh upload history
      await this.loadUploadHistory();
      
      return true;
    } catch (error) {
      console.error('Failed to upload blockchain:', error);
      toast({
        title: "Upload Failed",
        description: "An unexpected error occurred during upload",
        variant: "destructive",
      });
      return false;
    }
  }

  // Combine all active blockchains into one
  async combineAllActiveBlockchains(): Promise<CombinedBlockchain | null> {
    try {
      const activeUploads = this.uploadHistory.filter(upload => upload.is_active);
      
      if (activeUploads.length === 0) {
        console.log('No active blockchains found');
        this.combinedBlockchain = null;
        return null;
      }

      console.log(`🔄 Combining ${activeUploads.length} active blockchains...`);

      // Sort by upload timestamp to maintain order
      activeUploads.sort((a, b) => new Date(a.upload_timestamp).getTime() - new Date(b.upload_timestamp).getTime());

      // Initialize combined blockchain
      const combined: CombinedBlockchain = {
        chain: [],
        balances: {},
        mempool: [],
        pending_transactions: [],
        difficulty: 4,
        mining_reward: 50,
        total_supply: 21750000000000,
        source_files: [],
        total_blocks: 0,
        last_updated: new Date().toISOString()
      };

      // Combine all active blockchains
      for (const upload of activeUploads) {
        const data = upload.blockchain_data;
        
        // Combine chain (concatenate all blocks)
        if (data.chain && Array.isArray(data.chain)) {
          // Fix block indices before combining to maintain continuity
          const fixedChain = this.fixBlockIndices(data.chain, combined.chain.length);
          combined.chain.push(...fixedChain);
        }

        // Combine balances (sum up balances for each address)
        if (data.balances && typeof data.balances === 'object') {
          for (const [address, balance] of Object.entries(data.balances)) {
            const bal = typeof balance === 'number' ? balance : parseFloat(balance as string) || 0;
            combined.balances[address] = (combined.balances[address] || 0) + bal;
          }
        }

        // Combine mempool
        if (data.mempool && Array.isArray(data.mempool)) {
          combined.mempool.push(...data.mempool);
        }

        if (data.pending_transactions && Array.isArray(data.pending_transactions)) {
          combined.pending_transactions.push(...data.pending_transactions);
        }

        // Use the latest difficulty and mining reward from the most recent upload
        combined.difficulty = data.difficulty || combined.difficulty;
        combined.mining_reward = data.mining_reward || combined.mining_reward;
        combined.total_supply = data.total_supply || combined.total_supply;

        // Track source files
        combined.source_files.push(upload.upload_name);
      }

      // Calculate total blocks
      combined.total_blocks = combined.chain.length;

      // Remove duplicate transactions from mempool
      combined.mempool = this.removeDuplicateTransactions(combined.mempool);
      combined.pending_transactions = this.removeDuplicateTransactions(combined.pending_transactions);

      // Validate combined blockchain integrity
      const combinedValidation = this.validateBlockchainIntegrity(combined);
      if (!combinedValidation.isValid) {
        console.error('Combined blockchain validation failed:', combinedValidation.errors);
        // Show warning but don't fail completely - log the issues
        toast({
          title: "Combined Blockchain Warning",
          description: `Combined blockchain has ${combinedValidation.errors.length} validation issue(s). Check console for details.`,
          variant: "destructive",
        });
      }

      this.combinedBlockchain = combined;

      console.log('✅ Blockchains combined successfully:', {
        total_blocks: combined.total_blocks,
        total_wallets: Object.keys(combined.balances).length,
        source_files: combined.source_files.length,
        difficulty: combined.difficulty,
        mining_reward: combined.mining_reward
      });

      return combined;
    } catch (error) {
      console.error('Failed to combine blockchains:', error);
      return null;
    }
  }

  // Fix block indices when combining multiple blockchains
  private fixBlockIndices(chain: any[], startIndex: number): any[] {
    return chain.map((block, index) => {
      const fixedBlock = { ...block };
      const newIndex = startIndex + index;
      
      // Update block index
      fixedBlock.index = newIndex;
      
      // Update previous hash
      if (newIndex === 0) {
        // This should not happen in normal cases, but handle it
        fixedBlock.previousHash = "0";
      } else if (index === 0 && startIndex > 0) {
        // First block of a new blockchain part - link to previous combined block
        const previousCombinedBlock = chain[startIndex - 1];
        if (previousCombinedBlock && previousCombinedBlock.hash) {
          fixedBlock.previousHash = previousCombinedBlock.hash;
        }
      } else if (index > 0) {
        // Link to previous block in the same chain part
        const previousBlock = chain[index - 1];
        if (previousBlock && previousBlock.hash) {
          fixedBlock.previousHash = previousBlock.hash;
        }
      }
      
      return fixedBlock;
    });
  }

  // Remove duplicate transactions based on transaction ID
  private removeDuplicateTransactions(transactions: any[]): any[] {
    const seen = new Set();
    return transactions.filter(tx => {
      const txId = tx.tx_id || tx.id || JSON.stringify(tx);
      if (seen.has(txId)) {
        return false;
      }
      seen.add(txId);
      return true;
    });
  }

  // Get combined blockchain
  getCombinedBlockchain(): CombinedBlockchain | null {
    return this.combinedBlockchain;
  }

  // Load upload history
  async loadUploadHistory(): Promise<BlockchainUpload[]> {
    try {
      const { data, error } = await supabase
        .from('gsc_blockchain_uploads')
        .select('*')
        .order('upload_timestamp', { ascending: false })
        .limit(100); // Last 100 uploads

      if (error) {
        console.error('Failed to load upload history:', error);
        return [];
      }

      this.uploadHistory = data || [];
      return this.uploadHistory;
    } catch (error) {
      console.error('Failed to load upload history:', error);
      return [];
    }
  }

  // Get upload history
  getUploadHistory(): BlockchainUpload[] {
    return this.uploadHistory;
  }

  // Toggle active status of an upload
  async toggleUploadActive(uploadId: string): Promise<boolean> {
    try {
      const upload = this.uploadHistory.find(u => u.id === uploadId);
      if (!upload) return false;

      const { error } = await supabase
        .from('gsc_blockchain_uploads')
        .update({ is_active: !upload.is_active })
        .eq('id', uploadId);

      if (error) {
        console.error('Failed to toggle upload status:', error);
        return false;
      }

      console.log(`✅ Upload ${upload.is_active ? 'deactivated' : 'activated'} successfully`);
      await this.loadUploadHistory(); // Refresh history
      await this.combineAllActiveBlockchains(); // Recombine
      return true;
    } catch (error) {
      console.error('Failed to toggle upload status:', error);
      return false;
    }
  }

  // Delete an upload
  async deleteUpload(uploadId: string): Promise<boolean> {
    try {
      console.log(`🗑️ Attempting to delete upload: ${uploadId}`);
      
      // First check if upload exists
      const upload = this.uploadHistory.find(u => u.id === uploadId);
      if (!upload) {
        console.error(`❌ Upload not found: ${uploadId}`);
        throw new Error("Upload not found in local history");
      }
      
      console.log(`📋 Found upload to delete:`, {
        id: upload.id,
        name: upload.upload_name,
        size: upload.file_size,
        isActive: upload.is_active
      });

      // Delete from Supabase database
      const { error, data } = await supabase
        .from('gsc_blockchain_uploads')
        .delete()
        .eq('id', uploadId)
        .select(); // Return deleted data for confirmation

      if (error) {
        console.error('❌ Supabase delete error:', error);
        throw new Error(`Database error: ${error.message}`);
      }

      if (!data || data.length === 0) {
        console.error('❌ No data returned from delete operation');
        throw new Error("Delete operation failed - no data returned");
      }

      console.log('✅ Upload deleted successfully from Supabase:', data[0]);
      
      // Refresh history and recombine remaining blockchains
      await this.loadUploadHistory();
      await this.combineAllActiveBlockchains();
      
      console.log('🔄 History refreshed and blockchains recombined');
      return true;
    } catch (error) {
      console.error('❌ Failed to delete upload:', error);
      return false;
    }
  }

  // Check connection
  private async checkConnection() {
    try {
      const { data, error } = await supabase.from('gsc_blockchain_uploads').select('id').limit(1);
      this.isOnline = !error;
      if (error) {
        console.warn('Supabase connection failed:', error.message);
      } else {
        console.log('✅ Connected to Supabase successfully');
      }
    } catch (error) {
      this.isOnline = false;
      console.warn('Supabase offline:', error);
    }
  }

  // Check if service is online
  isServiceOnline(): boolean {
    return this.isOnline;
  }

  // Get server stats
  async getServerStats(): Promise<any> {
    try {
      const { data, error } = await supabase
        .from('gsc_blockchain_uploads')
        .select('file_size, upload_timestamp, is_active')
        .order('upload_timestamp', { ascending: false });

      if (error) {
        console.error('Failed to get server stats:', error);
        return null;
      }

      const totalUploads = data?.length || 0;
      const activeUploads = data?.filter(u => u.is_active).length || 0;
      const totalSize = data?.reduce((sum, upload) => sum + upload.file_size, 0) || 0;
      const latestUpload = data?.[0];

      return {
        totalUploads,
        activeUploads,
        totalSize,
        latestUpload: latestUpload?.upload_timestamp,
        isOnline: this.isOnline,
        combinedBlockchain: this.combinedBlockchain
      };
    } catch (error) {
      console.error('Failed to get server stats:', error);
      return null;
    }
  }
}

// Create singleton instance
export const multiBlockchainService = new MultiBlockchainService();
