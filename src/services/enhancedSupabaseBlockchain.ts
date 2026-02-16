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

export interface LatestBlockchain {
  upload_id: string;
  upload_name: string;
  file_size: number;
  file_hash: string;
  upload_timestamp: string;
  blockchain_data: any;
  chain_data: any;
  balances: any;
  mempool: any;
  difficulty: number;
  mining_reward: number;
  total_supply: number;
}

export class EnhancedSupabaseBlockchainService {
  private isOnline = true;
  private uploadHistory: BlockchainUpload[] = [];

  constructor() {
    this.checkConnection();
    this.setupRealtimeListener();
    this.loadUploadHistory();
  }

  // Setup real-time listener for blockchain updates
  private setupRealtimeListener() {
    try {
      // Listen to blockchain uploads table changes
      const channel = supabase
        .channel('blockchain-updates')
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'gsc_blockchain_uploads'
          },
          (payload) => {
            console.log('📡 Real-time blockchain update received:', payload);
            this.handleRealtimeUpdate(payload);
          }
        )
        .subscribe();

      console.log('✅ Real-time listener setup complete');
    } catch (error) {
      console.warn('Failed to setup real-time listener:', error);
    }
  }

  // Handle real-time updates
  private handleRealtimeUpdate(payload: any) {
    if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
      const newUpload = payload.new as BlockchainUpload;
      
      if (newUpload.is_active) {
        console.log('🔄 New active blockchain detected, updating local data...');
        
        // Update local storage with new blockchain data
        const blockchainData = {
          chain: newUpload.blockchain_data?.chain || [],
          balances: newUpload.blockchain_data?.balances || {},
          mempool: newUpload.blockchain_data?.mempool || newUpload.blockchain_data?.pending_transactions || [],
          difficulty: newUpload.metadata?.difficulty || 4,
          mining_reward: newUpload.metadata?.mining_reward || 50,
          total_supply: newUpload.metadata?.total_supply || 21750000000000
        };

        localStorage.setItem('gsc_blockchain_data', JSON.stringify(blockchainData));
        
        toast({
          title: "Blockchain Updated",
          description: `New blockchain "${newUpload.upload_name}" is now active.`,
        });

        // Reload page to refresh blockchain service
        setTimeout(() => {
          window.location.reload();
        }, 2000);
      }
    }
  }

  // Calculate SHA-256 hash of a string
  private async calculateHash(data: string): Promise<string> {
    const encoder = new TextEncoder();
    const dataBuffer = encoder.encode(data);
    const hashBuffer = await crypto.subtle.digest('SHA-256', dataBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  }

  // Upload blockchain data with professional handling
  async uploadBlockchain(
    blockchainData: any, 
    uploadName: string = `Blockchain_${new Date().toISOString().split('T')[0]}`
  ): Promise<boolean> {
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
      // Prepare blockchain data
      const cleanBlockchainData = {
        chain: blockchainData.chain || [],
        balances: blockchainData.balances || {},
        mempool: blockchainData.mempool || blockchainData.pending_transactions || [],
        pending_transactions: blockchainData.pending_transactions || []
      };

      // Calculate file size and hash
      const dataString = JSON.stringify(cleanBlockchainData);
      const fileSize = new Blob([dataString]).size;
      const fileHash = await this.calculateHash(dataString);

      // Prepare metadata
      const metadata = {
        difficulty: blockchainData.difficulty || 4,
        mining_reward: blockchainData.mining_reward || 50,
        total_supply: blockchainData.total_supply || 21750000000000,
        upload_source: 'admin_panel',
        original_filename: uploadName
      };

      console.log(`📤 Uploading blockchain: ${uploadName} (${(fileSize / 1024 / 1024).toFixed(2)} MB)`);

      // Use the professional upload function
      const { data, error } = await supabase.rpc('upload_blockchain_data', {
        p_upload_name: uploadName,
        p_file_size: fileSize,
        p_file_hash: fileHash,
        p_blockchain_data: cleanBlockchainData,
        p_metadata: metadata
      });

      if (error) {
        console.error('Failed to upload blockchain:', error);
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
        description: `Blockchain "${uploadName}" uploaded and activated (${(fileSize / 1024 / 1024).toFixed(2)} MB)`,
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

  // Download and combine all active blockchains
  async downloadLatestBlockchain(): Promise<any | null> {
    if (!this.isOnline) {
      console.warn('Cannot download blockchain: offline');
      return null;
    }

    try {
      console.log('📥 Downloading all active blockchains from server...');

      // Get all active uploads
      const { data: activeUploads, error } = await supabase
        .from('gsc_blockchain_uploads')
        .select('*')
        .eq('is_active', true)
        .order('upload_timestamp', { ascending: true });

      if (error) {
        console.error('Failed to get active uploads:', error);
        return null;
      }

      if (!activeUploads || activeUploads.length === 0) {
        console.log('No active blockchain uploads found');
        return null;
      }

      console.log(`Found ${activeUploads.length} active uploads, combining...`);

      // Combine all active blockchains
      const combinedData = {
        chain: [],
        balances: {},
        mempool: [],
        pending_transactions: [],
        difficulty: 4,
        mining_reward: 50,
        total_supply: 21750000000000,
        upload_info: {
          upload_names: [],
          total_files: activeUploads.length,
          combined_size: 0,
          latest_timestamp: null
        }
      };

      let blockIndex = 0;
      
      for (const upload of activeUploads) {
        const blockchainData = upload.blockchain_data;
        
        if (!blockchainData) continue;
        
        // Combine chain (fix block indices)
        if (blockchainData.chain && Array.isArray(blockchainData.chain)) {
          const fixedChain = blockchainData.chain.map((block, index) => ({
            ...block,
            index: blockIndex + index,
            previousHash: index === 0 && blockIndex > 0 
              ? combinedData.chain[combinedData.chain.length - 1]?.hash || "0"
              : block.previousHash
          }));
          combinedData.chain.push(...fixedChain);
          blockIndex += fixedChain.length;
        }
        
        // Combine balances (sum up)
        if (blockchainData.balances && typeof blockchainData.balances === 'object') {
          for (const [address, balance] of Object.entries(blockchainData.balances)) {
            const bal = typeof balance === 'number' ? balance : parseFloat(balance as string) || 0;
            combinedData.balances[address] = (combinedData.balances[address] || 0) + bal;
          }
        }
        
        // Combine mempool and pending transactions
        if (blockchainData.mempool && Array.isArray(blockchainData.mempool)) {
          combinedData.mempool.push(...blockchainData.mempool);
        }
        
        if (blockchainData.pending_transactions && Array.isArray(blockchainData.pending_transactions)) {
          combinedData.pending_transactions.push(...blockchainData.pending_transactions);
        }
        
        // Use latest values for difficulty, mining_reward, total_supply
        combinedData.difficulty = blockchainData.difficulty || combinedData.difficulty;
        combinedData.mining_reward = blockchainData.mining_reward || combinedData.mining_reward;
        combinedData.total_supply = blockchainData.total_supply || combinedData.total_supply;
        
        // Track upload info
        combinedData.upload_info.upload_names.push(upload.upload_name);
        combinedData.upload_info.combined_size += upload.file_size || 0;
        
        if (!combinedData.upload_info.latest_timestamp || 
            new Date(upload.upload_timestamp) > new Date(combinedData.upload_info.latest_timestamp)) {
          combinedData.upload_info.latest_timestamp = upload.upload_timestamp;
        }
      }
      
      // Remove duplicate transactions
      combinedData.mempool = this.removeDuplicateTransactions(combinedData.mempool);
      combinedData.pending_transactions = this.removeDuplicateTransactions(combinedData.pending_transactions);

      console.log('✅ Combined blockchain downloaded successfully');
      console.log(`📊 Total blocks: ${combinedData.chain.length}, Wallets: ${Object.keys(combinedData.balances).length}`);
      console.log(`📁 Combined from ${combinedData.upload_info.total_files} files (${(combinedData.upload_info.combined_size / 1024 / 1024).toFixed(2)} MB)`);
      
      return combinedData;
    } catch (error) {
      console.error('Failed to download blockchain:', error);
      return null;
    }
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

  // Import latest blockchain from server to local storage
  async importLatestFromServer(): Promise<boolean> {
    try {
      if (!this.isOnline) {
        throw new Error("No connection to Supabase server");
      }

      const serverData = await this.downloadLatestBlockchain();
      if (serverData) {
        localStorage.setItem('gsc_blockchain_data', JSON.stringify(serverData));
        
        toast({
          title: "Import Successful",
          description: `Latest blockchain "${serverData.upload_info?.upload_name || 'Unknown'}" imported successfully`,
        });

        // Reload the page to refresh the blockchain service
        setTimeout(() => {
          window.location.reload();
        }, 1000);
        return true;
      } else {
        throw new Error("No blockchain data found on server");
      }
    } catch (error) {
      console.error('Failed to import from server:', error);
      
      const errorMessage = error instanceof Error ? error.message : "Unknown error occurred";
      
      toast({
        title: "Import Failed",
        description: `Failed to import blockchain: ${errorMessage}`,
        variant: "destructive",
      });
      
      return false;
    }
  }

  // Load upload history
  async loadUploadHistory(): Promise<BlockchainUpload[]> {
    try {
      const { data, error } = await supabase
        .from('gsc_blockchain_uploads')
        .select('*')
        .order('upload_timestamp', { ascending: false })
        .limit(50); // Last 50 uploads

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

  // Activate a specific blockchain upload
  async activateUpload(uploadId: string): Promise<boolean> {
    try {
      // Deactivate all uploads
      await supabase
        .from('gsc_blockchain_uploads')
        .update({ is_active: false })
        .neq('id', '00000000-0000-0000-0000-000000000000');

      // Activate the selected upload
      const { error } = await supabase
        .from('gsc_blockchain_uploads')
        .update({ is_active: true })
        .eq('id', uploadId);

      if (error) {
        console.error('Failed to activate upload:', error);
        return false;
      }

      console.log('✅ Upload activated successfully');
      return true;
    } catch (error) {
      console.error('Failed to activate upload:', error);
      return false;
    }
  }

  // Delete an upload (only if not active)
  async deleteUpload(uploadId: string): Promise<boolean> {
    try {
      // Check if upload is active
      const { data: upload } = await supabase
        .from('gsc_blockchain_uploads')
        .select('is_active')
        .eq('id', uploadId)
        .single();

      if (upload?.is_active) {
        throw new Error("Cannot delete active blockchain upload");
      }

      const { error } = await supabase
        .from('gsc_blockchain_uploads')
        .delete()
        .eq('id', uploadId);

      if (error) {
        console.error('Failed to delete upload:', error);
        return false;
      }

      console.log('✅ Upload deleted successfully');
      await this.loadUploadHistory(); // Refresh history
      return true;
    } catch (error) {
      console.error('Failed to delete upload:', error);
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
        .select('file_size, upload_timestamp')
        .order('upload_timestamp', { ascending: false });

      if (error) {
        console.error('Failed to get server stats:', error);
        return null;
      }

      const totalUploads = data?.length || 0;
      const totalSize = data?.reduce((sum, upload) => sum + upload.file_size, 0) || 0;
      const latestUpload = data?.[0];

      return {
        totalUploads,
        totalSize,
        latestUpload: latestUpload?.upload_timestamp,
        isOnline: this.isOnline
      };
    } catch (error) {
      console.error('Failed to get server stats:', error);
      return null;
    }
  }

  // Get the currently active blockchain upload
  async getActiveUpload(): Promise<BlockchainUpload | null> {
    try {
      if (!this.isOnline) {
        console.warn('Cannot get active upload: offline');
        return null;
      }

      const { data, error } = await supabase
        .from('gsc_blockchain_uploads')
        .select('*')
        .eq('is_active', true)
        .order('upload_timestamp', { ascending: false })
        .limit(1)
        .single();

      if (error) {
        console.error('Failed to get active upload:', error);
        return null;
      }

      return data;
    } catch (error) {
      console.error('Error getting active upload:', error);
      return null;
    }
  }
}

// Create singleton instance
export const enhancedSupabaseBlockchainService = new EnhancedSupabaseBlockchainService();
