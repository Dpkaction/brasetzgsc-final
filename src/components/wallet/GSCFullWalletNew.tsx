import React, { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuItem, 
  DropdownMenuSeparator, 
  DropdownMenuTrigger 
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { 
  ChevronDown, 
  Copy, 
  Send, 
  Download, 
  Upload,
  Key,
  FileText,
  Plus,
  Check,
  MoreVertical,
  Trash2,
  Edit,
  RefreshCw
} from "lucide-react";
import { gscBlockchainService, GSCWallet } from "@/services/gscBlockchain";

const GSCFullWallet = () => {
  const [wallets, setWallets] = useState<GSCWallet[]>([]);
  const [selectedWallet, setSelectedWallet] = useState<string | null>(null);
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const [isCreatingWallet, setIsCreatingWallet] = useState(false);
  const [showCreateWallet, setShowCreateWallet] = useState(false);
  const [activeTab, setActiveTab] = useState("overview");
  const [showBackupWallet, setShowBackupWallet] = useState(false);
  const [showRestoreWallet, setShowRestoreWallet] = useState(false);
  const [showPaperWallet, setShowPaperWallet] = useState(false);
  const [showPrivateKey, setShowPrivateKey] = useState(false);
  const [showNameConflict, setShowNameConflict] = useState(false);
  const [showEditWalletName, setShowEditWalletName] = useState(false);
  const [conflictWalletName, setConflictWalletName] = useState("");
  const [newWalletName, setNewWalletName] = useState("");
  const [editWalletName, setEditWalletName] = useState("");
  const [pendingRestoreFile, setPendingRestoreFile] = useState<File | null>(null);
  
  // Form states
  const [walletName, setWalletName] = useState("");
  const [sendAddress, setSendAddress] = useState("");
  const [sendAmount, setSendAmount] = useState("");
  const [sendFee, setSendFee] = useState("0.1");
  
  // Transaction history state
  const [transactionHistory, setTransactionHistory] = useState<Array<{
    transaction: any;
    type: 'sent' | 'received';
    amount: number;
    counterparty: string;
    timestamp: number;
    date: string;
  }>>([]);
  const [selectedTransaction, setSelectedTransaction] = useState<any>(null);
  const [showTransactionDetails, setShowTransactionDetails] = useState(false);
  
  // Transaction Explorer state
  const [searchTxId, setSearchTxId] = useState("");
  const [searchResult, setSearchResult] = useState<any>(null);
  const [searchError, setSearchError] = useState("");
  const [isSending, setIsSending] = useState(false);

  const dedupeWalletsByAddress = (list: GSCWallet[]): GSCWallet[] => {
    const byAddress = new Map<string, GSCWallet>();
    for (const w of list) {
      if (!w || !w.address) continue;
      byAddress.set(w.address, w);
    }
    return Array.from(byAddress.values());
  };

  const loadWallets = async (activeBlockchainData?: any) => {
    try {
      let loadedWallets = gscBlockchainService.getWallets();
      console.log("=== LOADING WALLETS ===");
      console.log("All wallets from service:", loadedWallets);
      
      // Always show all created wallets
      if (!Array.isArray(loadedWallets)) {
        console.warn("getWallets() did not return an array, using empty array");
        setWallets([]);
        return;
      }
      
      // Show all wallets, but prioritize those with blockchain balances
      if (activeBlockchainData && activeBlockchainData.balances) {
        const activeWalletAddresses = Object.keys(activeBlockchainData.balances || {});
        console.log("Active blockchain wallet addresses:", activeWalletAddresses);
        
        // Sort wallets: those with blockchain balance first, then others
        loadedWallets.sort((a, b) => {
          const aHasBalance = activeWalletAddresses.includes(a.address);
          const bHasBalance = activeWalletAddresses.includes(b.address);
          
          if (aHasBalance && !bHasBalance) return -1; // a comes first
          if (!aHasBalance && bHasBalance) return 1;  // b comes first
          return 0; // maintain original order
        });
        
        // Update balances for wallets that exist in blockchain
        loadedWallets = loadedWallets.map(wallet => {
          if (!wallet || !wallet.address) {
            return null;
          }
          
          const balance = activeBlockchainData.balances[wallet.address] || 0;
          console.log(`Wallet ${wallet.name} (${wallet.address}): balance ${balance} GSC`);
          return {
            ...wallet,
            balance: balance
          };
        }).filter(wallet => wallet !== null);

        loadedWallets = dedupeWalletsByAddress(loadedWallets as GSCWallet[]);
        console.log("Updated wallets with blockchain balances:", loadedWallets);
      }
      
      loadedWallets = dedupeWalletsByAddress(loadedWallets as GSCWallet[]);
      
      // Set wallets array
      setWallets(loadedWallets);
      console.log("Final wallets array:", loadedWallets);
      
      // Only auto-select first wallet if none selected AND we're not creating a new wallet
      if (!selectedWallet && !isCreatingWallet && loadedWallets.length > 0 && loadedWallets[0]) {
        console.log("Setting first wallet as selected:", loadedWallets[0].address);
        setSelectedWallet(loadedWallets[0].address);
      }
      
      // IMPORTANT: Don't override selected wallet if it already exists and is in the wallet list
      // OR if we're in the middle of creating a new wallet
      if (selectedWallet && !isCreatingWallet) {
        const selectedWalletExists = loadedWallets.find(w => w.address === selectedWallet);
        if (selectedWalletExists) {
          console.log("Preserving selected wallet:", selectedWallet);
          // Don't change the selected wallet - keep the user's choice
        } else {
          console.log("Selected wallet not found in list, selecting first available");
          setSelectedWallet(loadedWallets[0]?.address || null);
        }
      }
      
      // Load transaction history for the active wallet
      setTimeout(() => loadTransactionHistory(), 100);
    } catch (error) {
      console.error("Error loading wallets:", error);
      setWallets([]);
    }
  };

  const getActiveWallet = (): GSCWallet | null => {
    if (!Array.isArray(wallets) || wallets.length === 0) {
      return null;
    }
    
    try {
      return wallets.find(w => w && w.address === selectedWallet) || null;
    } catch (error) {
      console.error("Error getting active wallet:", error);
      return null;
    }
  };

  const loadTransactionHistory = () => {
    try {
      const activeWallet = getActiveWallet();
      console.log("=== LOADING TRANSACTION HISTORY ===");
      console.log("Selected wallet name:", selectedWallet);
      console.log("Active wallet:", activeWallet);
      console.log("All wallets:", wallets);
      
      if (activeWallet && activeWallet.address) {
        console.log("Loading history for address:", activeWallet.address);
        const history = gscBlockchainService.getTransactionHistory(activeWallet.address);
        console.log("Transaction history loaded:", history?.length || 0, "transactions");
        
        // Transform raw transactions into the expected format
        const transformedHistory = Array.isArray(history) ? history.map(tx => {
          if (!tx || typeof tx !== 'object' || !tx.tx_id) {
            console.warn("Invalid transaction object:", tx);
            return null;
          }
          
          const isSent = tx.sender === activeWallet.address;
          const counterparty = isSent ? tx.receiver : tx.sender;
          const date = new Date((tx.timestamp || 0) * 1000).toLocaleDateString();
          
          return {
            transaction: tx,
            type: isSent ? 'sent' as const : 'received' as const,
            amount: isSent ? -(tx.amount || 0) : (tx.amount || 0),
            counterparty: counterparty || 'Unknown',
            timestamp: tx.timestamp || 0,
            date: date
          };
        }).filter(item => item !== null) : [];
        
        setTransactionHistory(transformedHistory);
      } else {
        console.log("No active wallet found");
        setTransactionHistory([]);
      }
    } catch (error) {
      console.error("Error loading transaction history:", error);
      setTransactionHistory([]);
    }
  };

  useEffect(() => {
    // Skip automatic wallet loading on initial mount to show "Create or Import" first
    if (!isInitialLoad) {
      const fetchActiveUpload = async () => {
        try {
          // Import enhanced service to get active upload
          const { enhancedSupabaseBlockchainService } = await import('@/services/enhancedSupabaseBlockchain');
          
          const active = await enhancedSupabaseBlockchainService.getActiveUpload();
          console.log('Active upload:', active);
          setActiveUpload(active);
          
          if (active && active.blockchain_data) {
            await loadWallets(active.blockchain_data);
          } else {
            await loadWallets(); // Fallback to all wallets
          }
        } catch (error) {
          console.error('Failed to fetch active upload:', error);
          await loadWallets(); // Fallback
        }
      };

      fetchActiveUpload();
    }
  }, [isInitialLoad]);

  useEffect(() => {
    loadTransactionHistory();
  }, [selectedWallet]);

  // Listen for blockchain upload switching and refresh events
  useEffect(() => {
    const handleUploadSwitched = async (event: CustomEvent) => {
      console.log('Blockchain upload switched event received:', event.detail.uploadId);
      if (!isInitialLoad) {
        const fetchActiveUpload = async () => {
          try {
            const { enhancedSupabaseBlockchainService } = await import('@/services/enhancedSupabaseBlockchain');
            const active = await enhancedSupabaseBlockchainService.getActiveUpload();
            setActiveUpload(active);
            
            if (active && active.blockchain_data) {
              await loadWallets(active.blockchain_data);
            } else {
              await loadWallets();
            }
          } catch (error) {
            console.error('Failed to fetch active upload:', error);
            await loadWallets();
          }
        };
        fetchActiveUpload();
      }
    };

    const handleReload = () => {
      console.log(' Reloading blockchain data...');
      if (!isInitialLoad) {
        loadWallets();
      }
    };

    // Check if we're coming from home page and refresh blockchain once
    const checkAndRefreshBlockchain = async () => {
      if (!isInitialLoad) {
        const hasRefreshed = sessionStorage.getItem('blockchain_refreshed_on_wallet_access');
        
        if (!hasRefreshed) {
          console.log('First wallet access from home page - refreshing blockchain...');
          
          sessionStorage.setItem('blockchain_refreshed_on_wallet_access', 'true');
          await gscBlockchainService.refreshFromSupabase();
          
          const fetchActiveUpload = async () => {
            try {
              const { enhancedSupabaseBlockchainService } = await import('@/services/enhancedSupabaseBlockchain');
              const active = await enhancedSupabaseBlockchainService.getActiveUpload();
              setActiveUpload(active);
              
              if (active && active.blockchain_data) {
                await loadWallets(active.blockchain_data);
              } else {
                await loadWallets();
              }
            } catch (error) {
              console.error('Failed to fetch active upload:', error);
              await loadWallets();
            }
          };
          fetchActiveUpload();
          
          const { toast } = await import('@/hooks/use-toast');
          toast({
            title: "Blockchain Refreshed",
            description: "Latest blockchain data loaded from server",
          });
        }
      }
    };

    window.addEventListener('blockchainUploadSwitched', handleUploadSwitched as EventListener);
    window.addEventListener('reloadBlockchainData', handleReload);
    
    checkAndRefreshBlockchain();

    return () => {
      window.removeEventListener('blockchainUploadSwitched', handleUploadSwitched as EventListener);
      window.removeEventListener('reloadBlockchainData', handleReload);
    };
  }, [isInitialLoad]);

  const [refreshing, setRefreshing] = useState(false);
  const [activeUpload, setActiveUpload] = useState<any>(null);
  const [uploadHistory, setUploadHistory] = useState<any[]>([]);
  
  const refreshBlockchainFromSupabase = async () => {
    try {
      setRefreshing(true);
      console.log('🔄 Manually refreshing blockchain from Supabase...');
      
      const success = await gscBlockchainService.refreshFromSupabase();
      
      if (success) {
        // Reload the active upload after refresh
        const { enhancedSupabaseBlockchainService } = await import('@/services/enhancedSupabaseBlockchain');
        const active = await enhancedSupabaseBlockchainService.getActiveUpload();
        setActiveUpload(active);
        
        if (active && active.blockchain_data) {
          await loadWallets(active.blockchain_data);
        } else {
          await loadWallets();
        }
        
        await loadTransactionHistory();
        
        toast({
          title: "Refresh Successful",
          description: "Blockchain data refreshed from Supabase",
        });
      } else {
        toast({
          title: "Refresh Failed",
          description: "Failed to refresh blockchain from Supabase",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error('Error refreshing blockchain:', error);
      toast({
        title: "Refresh Error",
        description: "An error occurred while refreshing blockchain",
        variant: "destructive",
      });
    } finally {
      setRefreshing(false);
    }
  };


  const handleCreateWallet = async () => {
    // Professional wallet name validation
    if (!walletName.trim()) {
      toast({
        title: "Validation Error",
        description: "Please enter a wallet name",
        variant: "destructive",
      });
      return;
    }

    // Check wallet name length
    if (walletName.trim().length < 3) {
      toast({
        title: "Validation Error", 
        description: "Wallet name must be at least 3 characters long",
        variant: "destructive",
      });
      return;
    }

    // Check wallet name format (letters/numbers/spaces/_/-)
    if (!/^[a-zA-Z0-9\s_-]+$/.test(walletName.trim())) {
      toast({
        title: "Validation Error",
        description: "Wallet name can only contain letters, numbers, spaces, '_' and '-'",
        variant: "destructive",
      });
      return;
    }

    const baseName = walletName.trim();
    const allKnownWallets = dedupeWalletsByAddress([
      ...wallets,
      ...(Array.isArray(gscBlockchainService.getWallets()) ? gscBlockchainService.getWallets() : []),
    ]);
    const nameExists = (name: string) =>
      allKnownWallets.some(w => w?.name?.toLowerCase() === name.toLowerCase());

    // If name already exists, automatically generate a unique name (professional UX)
    let finalName = baseName;
    if (nameExists(finalName)) {
      let i = 1;
      while (nameExists(`${baseName}_${i}`)) i += 1;
      finalName = `${baseName}_${i}`;
      toast({
        title: "Name Adjusted",
        description: `Wallet name already exists. Using "${finalName}" instead.`,
      });
    }

    try {
      // Set isInitialLoad to false to enable wallet loading
      setIsInitialLoad(false);
      
      // Set creating wallet flag to prevent selection override
      setIsCreatingWallet(true);
      
      // Show loading toast
      toast({
        title: "Creating Wallet",
        description: "Generating secure wallet with cryptographic keys...",
      });
      
      // Create new wallet using professional blockchain service
      const newWallet = await gscBlockchainService.createWallet(finalName);
      
      // Verify wallet was created properly
      if (!newWallet || !newWallet.address || !newWallet.private_key) {
        throw new Error("Wallet creation failed - invalid wallet data");
      }
      
      // Get the correct balance for the newly created wallet address
      const correctBalance = gscBlockchainService.getWalletBalance(newWallet.address);
      
      // Update new wallet with correct balance immediately
      newWallet.balance = correctBalance;
      
      // Add new wallet to existing wallets (don't clear them)
      const updatedWallets = dedupeWalletsByAddress([...wallets, newWallet]);
      setWallets(updatedWallets);
      
      // Force select the new wallet immediately
      setSelectedWallet(newWallet.address);
      
      // Professional success logging
      console.log(`✅ Professional wallet created successfully:`);
      console.log(`   Name: ${newWallet.name}`);
      console.log(`   Address: ${newWallet.address}`);
      console.log(`   Balance: ${correctBalance.toFixed(8)} GSC`);
      console.log(`   Created: ${newWallet.created}`);
      console.log(`   Encrypted: ${newWallet.encrypted}`);
      
      toast({
        title: "✅ Wallet Created Successfully",
        description: `Professional wallet "${newWallet.name}" created with address ${newWallet.address}`,
      });
      
      setShowCreateWallet(false);
      setWalletName("");
      
      // Force a re-render to ensure the new wallet is selected
      setTimeout(() => {
        setSelectedWallet(newWallet.address);
        loadTransactionHistory(); // Load history for new wallet
        setIsCreatingWallet(false); // Clear the flag after everything is set
        
        toast({
          title: "Wallet Ready",
          description: `Your professional wallet "${newWallet.name}" is now ready to use`,
        });
      }, 100);
      
    } catch (error) {
      console.error("Professional wallet creation failed:", error);
      setIsCreatingWallet(false);

      const message = error instanceof Error ? error.message : String(error);
      
      toast({
        title: "❌ Wallet Creation Failed",
        description: `Failed to create professional wallet: ${message}`,
        variant: "destructive",
      });
    }
  };

  const handleSendTransaction = async () => {
    const wallet = getActiveWallet();
    if (!wallet) {
      toast({
        title: "Error",
        description: "No wallet selected",
        variant: "destructive",
      });
      return;
    }

    if (!sendAddress.trim() || !sendAmount.trim()) {
      toast({
        title: "Error",
        description: "Please enter recipient address and amount",
        variant: "destructive",
      });
      return;
    }

    // Validate minimum fee
    const feeAmount = parseFloat(sendFee);
    if (isNaN(feeAmount) || feeAmount < 0.1) {
      toast({
        title: "Error",
        description: "Minimum transaction fee is 0.1 GSC",
        variant: "destructive",
      });
      return;
    }

    // Set loading state
    setIsSending(true);

    try {
      // Debug logging before transaction
      console.log("=== WALLET UI DEBUG ===");
      console.log("Selected wallet:", wallet);
      console.log("Wallet address:", wallet.address);
      console.log("Wallet balance (UI):", wallet.balance);
      console.log("Send address:", sendAddress);
      console.log("Send amount:", parseFloat(sendAmount));
      
      // Get fresh balance from blockchain service
      const freshBalance = gscBlockchainService.getWalletBalance(wallet.address);
      console.log("Fresh balance from service:", freshBalance);

      const success = await gscBlockchainService.sendTransaction(wallet, sendAddress, parseFloat(sendAmount));
      if (success) {
        setSendAddress("");
        setSendAmount("");
        loadWallets();
        loadTransactionHistory(); // Refresh transaction history after sending
        
        toast({
          title: "GSC Transaction Sent",
          description: `Successfully sent ${parseFloat(sendAmount)} GSC to ${sendAddress.substring(0, 20)}... (Fee: 0.1 GSC)`,
        });
      } else {
        toast({
          title: "Transaction Failed",
          description: "Transaction could not be processed. Please check your balance and try again.",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error("Transaction error:", error);
      toast({
        title: "Transaction Error",
        description: "An unexpected error occurred while processing your transaction.",
        variant: "destructive",
      });
    } finally {
      // Reset loading state
      setIsSending(false);
    }
  };

  const copyAddress = () => {
    const wallet = getActiveWallet();
    if (wallet) {
      navigator.clipboard.writeText(wallet.address);
      toast({
        title: "Address Copied",
        description: "Wallet address copied to clipboard",
      });
    }
  };

  const handleTransactionClick = (historyItem: any) => {
    setSelectedTransaction(historyItem.transaction);
    setShowTransactionDetails(true);
  };

  const copyTransactionId = () => {
    if (selectedTransaction?.tx_id) {
      navigator.clipboard.writeText(selectedTransaction.tx_id);
      toast({
        title: "Transaction ID Copied",
        description: "Transaction ID copied to clipboard",
      });
    }
  };

  const handleSearchTransaction = () => {
    if (!searchTxId.trim()) {
      setSearchError("Please enter a transaction ID");
      return;
    }

    setSearchError("");
    const result = gscBlockchainService.searchTransactionById(searchTxId.trim());
    
    if (result) {
      setSearchResult(result);
      toast({
        title: "Transaction Found",
        description: `Found transaction: ${searchTxId.substring(0, 20)}...`,
      });
    } else {
      setSearchResult(null);
      setSearchError("Transaction not found in blockchain");
      toast({
        title: "Transaction Not Found",
        description: "No transaction found with this ID",
        variant: "destructive",
      });
    }
  };

  const handleRestoreWallet = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        // Set isInitialLoad to false to enable wallet loading
        setIsInitialLoad(false);
        
        const backupData = JSON.parse(e.target?.result as string);
        
        // Handle different backup formats
        let walletData;
        if (backupData.wallet_data) {
          // Complex backup format with nested wallet_data
          walletData = {
            name: backupData.wallet_name || backupData.wallet_data.name,
            address: backupData.wallet_data.master_address,
            private_key: backupData.wallet_data.master_private_key,
            public_key: backupData.wallet_data.master_public_key,
            balance: backupData.wallet_data.balance || 0,
            created: backupData.wallet_data.created,
            encrypted: backupData.wallet_data.encrypted || false
          };
        } else {
          // Simple backup format
          walletData = backupData;
        }
        
        // Check if wallet name already exists
        const existingWallet = Array.isArray(wallets) ? wallets.find(w => w && w.name === walletData.name) : null;
        if (existingWallet) {
          setConflictWalletName(walletData.name);
          setPendingRestoreFile(file);
          setShowNameConflict(true);
          return;
        }

        // Import wallet directly using the exact address from backup file
        const importedWallet = await gscBlockchainService.importWalletWithAddress(
          walletData.name, 
          walletData.address, // Use exact address from backup file
          walletData.private_key,
          walletData.public_key
        );
        
        // Always update balance from blockchain data, ignore backup file balance
        const blockchainBalance = gscBlockchainService.getWalletBalance(walletData.address);
        importedWallet.balance = blockchainBalance; // Use blockchain balance, not backup balance
        
        // Add imported wallet to existing wallets (don't clear them)
        const updatedWallets = dedupeWalletsByAddress([...wallets, importedWallet]);
        setWallets(updatedWallets);
        setSelectedWallet(importedWallet.address);
        
        // Force reload transaction history for the imported wallet
        setTimeout(() => {
          console.log('Auto-reloading transaction history for imported wallet...');
          loadTransactionHistory();
        }, 500);
        
        toast({
          title: "Wallet Imported",
          description: `Successfully imported wallet: ${importedWallet.name}. Balance: ${importedWallet.balance.toFixed(8)} GSC`,
        });
        
        setShowRestoreWallet(false);
      } catch (error) {
        toast({
          title: "Import Failed",
          description: `Failed to import wallet: ${error}`,
          variant: "destructive",
        });
      }
    };
    reader.readAsText(file);
  };

  const handleNameConflictResolve = async () => {
    if (!pendingRestoreFile || !newWalletName.trim()) {
      toast({
        title: "Error",
        description: "Please enter a new wallet name",
        variant: "destructive",
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        // Set isInitialLoad to false to enable wallet loading
        setIsInitialLoad(false);
        
        const backupData = JSON.parse(e.target?.result as string);
        
        // Handle different backup formats
        let walletData;
        if (backupData.wallet_data) {
          // Complex backup format with nested wallet_data
          walletData = {
            name: newWalletName,
            address: backupData.wallet_data.master_address,
            private_key: backupData.wallet_data.master_private_key,
            public_key: backupData.wallet_data.master_public_key,
            balance: backupData.wallet_data.balance || 0,
            created: backupData.wallet_data.created,
            encrypted: backupData.wallet_data.encrypted || false
          };
        } else {
          // Simple backup format
          walletData = backupData;
          walletData.name = newWalletName;
        }
        
        const importedWallet = await gscBlockchainService.importWalletWithAddress(
          newWalletName, 
          walletData.address, // Use exact address from backup file
          walletData.private_key,
          walletData.public_key
        );
        
        // Always update balance from blockchain data, ignore backup file balance
        const blockchainBalance = gscBlockchainService.getWalletBalance(walletData.address);
        importedWallet.balance = blockchainBalance; // Use blockchain balance, not backup balance
        
        // Add imported wallet to existing wallets (don't clear them)
        const updatedWallets = dedupeWalletsByAddress([...wallets, importedWallet]);
        setWallets(updatedWallets);
        setSelectedWallet(importedWallet.address);
        
        // Force reload transaction history for the imported wallet
        setTimeout(() => {
          console.log('Auto-reloading transaction history for imported wallet (name conflict resolved)...');
          loadTransactionHistory();
        }, 500);
        
        toast({
          title: "Wallet Imported",
          description: `Successfully imported wallet: ${importedWallet.name}. Balance: ${importedWallet.balance.toFixed(8)} GSC`,
        });
        
        setShowNameConflict(false);
        setShowRestoreWallet(false);
        setNewWalletName("");
        setPendingRestoreFile(null);
      } catch (error) {
        toast({
          title: "Import Failed",
          description: `Failed to import wallet: ${error}`,
          variant: "destructive",
        });
      }
    };
    reader.readAsText(pendingRestoreFile);
  };

  const handleEditWalletName = () => {
    const wallet = getActiveWallet();
    if (!wallet) {
      toast({
        title: "Error",
        description: "No wallet selected",
        variant: "destructive",
      });
      return;
    }

    if (!editWalletName.trim()) {
      toast({
        title: "Error",
        description: "Please enter a wallet name",
        variant: "destructive",
      });
      return;
    }

    if (editWalletName.trim() === wallet.name) {
      toast({
        title: "Info",
        description: "Wallet name is already the same",
        variant: "default",
      });
      setShowEditWalletName(false);
      setEditWalletName("");
      return;
    }

    try {
      // Update wallet name in the blockchain service
      const updatedWallet = gscBlockchainService.updateWalletName(wallet.address, editWalletName.trim());
      
      if (updatedWallet) {
        // Update local state
        setWallets(prev => dedupeWalletsByAddress(prev.map(w => 
          w.address === wallet.address ? { ...w, name: editWalletName.trim() } : w
        )));
        setSelectedWallet(wallet.address);
        
        toast({
          title: "Wallet Name Updated",
          description: `Successfully renamed wallet to "${editWalletName.trim()}"`,
        });
        
        setShowEditWalletName(false);
        setEditWalletName("");
      } else {
        throw new Error("Failed to update wallet name");
      }
    } catch (error) {
      toast({
        title: "Error",
        description: `Failed to update wallet name: ${error}`,
        variant: "destructive",
      });
    }
  };

  const handleBackupWallet = () => {
    const wallet = getActiveWallet();
    if (!wallet) {
      toast({
        title: "Error",
        description: "No wallet selected for backup",
        variant: "destructive",
      });
      return;
    }

    try {
      // Use the blockchain service's professional backup method
      gscBlockchainService.backupWallet(wallet);
      
      toast({
        title: "Backup Created",
        description: `Professional wallet backup created: ${wallet.name}`,
      });
      
      setShowBackupWallet(false);
    } catch (error) {
      console.error("Backup failed:", error);
      toast({
        title: "Backup Failed",
        description: `Failed to create backup: ${error}`,
        variant: "destructive",
      });
    }
  };

  const blockchainStats = gscBlockchainService.getBlockchainStats();

  return (
    <div className="w-full max-w-7xl mx-auto p-2 sm:p-4 lg:p-6 space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="bg-gray-800/50 backdrop-blur-sm border border-gray-700 rounded-2xl p-4 sm:p-6 shadow-lg shadow-black/20 ring-1 ring-white/5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-white">GSC Wallet</h1>
            <p className="text-sm text-gray-400">Production-Grade Blockchain Wallet</p>
          </div>
          
          <div className="flex items-center gap-4">
            {/* Active Wallet Display */}
            {selectedWallet && (
              <div className="text-center sm:text-right">
                <p className="text-sm text-gray-400">Active Wallet</p>
                <p className="text-white font-medium truncate max-w-[200px]">{getActiveWallet()?.name || ""}</p>
                <p className="text-xs text-yellow-400">
                  Balance: {getActiveWallet()?.balance?.toFixed(8) || "0.00000000"} GSC
                </p>
              </div>
            )}
            
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="border-yellow-500/30 hover:bg-yellow-500/10 text-yellow-400 w-full sm:w-auto">
                  {selectedWallet ? "Wallet Options" : "Select Wallet"}
                  <ChevronDown className="w-4 h-4 ml-2" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="bg-gray-800/95 backdrop-blur-sm border-gray-700/60 w-72 rounded-xl shadow-lg shadow-black/20 ring-1 ring-white/5 p-2">
                {/* Current Active Wallet Only */}
                {Array.isArray(wallets) && wallets.length > 0 && selectedWallet && (
                  <>
                    <div className="px-3 py-2 text-xs text-gray-400 font-medium uppercase tracking-wider">Active Wallet</div>
                    {wallets.filter(wallet => selectedWallet === wallet.address).map((wallet) => {
                      if (!wallet || !wallet.name || !wallet.address) {
                        return null;
                      }
                      return (
                        <DropdownMenuItem 
                          key={wallet.address}
                          className="text-white bg-gray-700/50 flex flex-col items-start py-4 px-3 cursor-default rounded-lg mb-2 border border-gray-600/30"
                        >
                          <div className="flex items-center justify-between w-full">
                            <span className="font-medium text-sm">{wallet.name}</span>
                            <Check className="w-4 h-4 text-green-400" />
                          </div>
                          <div className="text-xs text-gray-400 mt-2 leading-relaxed">
                            Balance: {wallet.balance?.toFixed(8) || "0.00000000"} GSC
                            {wallet.isActive && (
                              <span className="ml-2 text-xs text-green-400">● Active</span>
                            )}
                          </div>
                        </DropdownMenuItem>
                      );
                    })}
                    <DropdownMenuSeparator className="bg-gray-600/50 my-2" />
                  </>
                )}
                
                {/* Wallet Actions */}
                <div className="px-3 py-2 text-xs text-gray-400 font-medium uppercase tracking-wider">Wallet Actions</div>
                <DropdownMenuItem onClick={() => setShowCreateWallet(true)} className="text-white hover:bg-gray-700/50 py-3 px-3 rounded-lg mb-1">
                  <Plus className="w-4 h-4 mr-3" />
                  Create New Wallet
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setShowRestoreWallet(true)} className="text-white hover:bg-gray-700/50 py-3 px-3 rounded-lg mb-1">
                  <Upload className="w-4 h-4 mr-3" />
                  Import/Restore Wallet
                </DropdownMenuItem>
                <DropdownMenuSeparator className="bg-gray-600/50 my-2" />
                <DropdownMenuItem onClick={() => setShowBackupWallet(true)} className="text-white hover:bg-gray-700/50 py-3 px-3 rounded-lg mb-1" disabled={!selectedWallet}>
                  <Download className="w-4 h-4 mr-3" />
                  Backup Wallet
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => {
                  setShowEditWalletName(true);
                  // Pre-fill current wallet name
                  const currentWallet = getActiveWallet();
                  if (currentWallet) {
                    setEditWalletName(currentWallet.name);
                  }
                }} className="text-white hover:bg-gray-700/50 py-3 px-3 rounded-lg mb-1" disabled={!selectedWallet}>
                  <Edit className="w-4 h-4 mr-3" />
                  Edit Wallet Name
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setShowPrivateKey(true)} className="text-white hover:bg-gray-700/50 py-3 px-3 rounded-lg mb-1" disabled={!selectedWallet}>
                  <Key className="w-4 h-4 mr-3" />
                  Check Private Key
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setShowPaperWallet(true)} className="text-white hover:bg-gray-700/50 py-3 px-3 rounded-lg mb-1">
                  <FileText className="w-4 h-4 mr-3" />
                  Generate Paper Wallet
                </DropdownMenuItem>
                <DropdownMenuSeparator className="bg-gray-600/50 my-2" />
                <DropdownMenuItem onClick={() => {
                  console.log("Force refreshing transaction history...");
                  loadTransactionHistory();
                }} className="text-purple-400 hover:bg-gray-700/50 py-3 px-3 rounded-lg">
                  <RefreshCw className="w-4 h-4 mr-3" />
                  Refresh Transaction History
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            
            {/* Login ID Display */}
            {getActiveWallet() && (
              <div className="font-mono text-xs text-white break-all">
                {getActiveWallet()?.address || "No wallet selected"}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Content */}
      {Array.isArray(wallets) && wallets.length > 0 && selectedWallet && getActiveWallet() ? (
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="w-full bg-gradient-to-r from-gray-900/90 via-gray-800/80 to-gray-900/90 backdrop-blur-2xl border-0 rounded-3xl p-3 sm:static sm:top-auto sm:z-auto sticky top-2 z-30 shadow-2xl shadow-black/40">
            <div className="space-y-3">
              {/* Mobile row 1: Overview / Send / Receive */}
              <div className="grid grid-cols-3 gap-3 sm:hidden">
                <TabsTrigger
                  value="overview"
                  className="h-12 w-full justify-center rounded-2xl px-3 text-[11px] font-bold whitespace-nowrap text-gray-300 bg-gradient-to-r from-gray-700/60 to-gray-800/60 data-[state=active]:from-gradient-to-r data-[state=active]:from-blue-600/80 data-[state=active]:to-purple-600/80 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/30 transition-all duration-300 transform data-[state=active]:scale-105"
                >
                  <span className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-blue-400"></span>
                    Overview
                  </span>
                </TabsTrigger>
                <TabsTrigger
                  value="send"
                  className="h-12 w-full justify-center rounded-2xl px-3 text-[11px] font-bold whitespace-nowrap text-gray-300 bg-gradient-to-r from-gray-700/60 to-gray-800/60 data-[state=active]:from-gradient-to-r data-[state=active]:from-blue-600/80 data-[state=active]:to-purple-600/80 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/30 transition-all duration-300 transform data-[state=active]:scale-105"
                >
                  <span className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-purple-400"></span>
                    Send
                  </span>
                </TabsTrigger>
                <TabsTrigger
                  value="receive"
                  className="h-12 w-full justify-center rounded-2xl px-3 text-[11px] font-bold whitespace-nowrap text-gray-300 bg-gradient-to-r from-gray-700/60 to-gray-800/60 data-[state=active]:from-gradient-to-r data-[state=active]:from-blue-600/80 data-[state=active]:to-purple-600/80 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/30 transition-all duration-300 transform data-[state=active]:scale-105"
                >
                  <span className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-green-400"></span>
                    Receive
                  </span>
                </TabsTrigger>
              </div>

              {/* Mobile row 2: remaining tabs (scroll) */}
              <div className="sm:hidden overflow-x-auto scrollbar-hide -mx-3 px-3">
                <div className="flex min-w-max items-center gap-3 pb-1">
                  <TabsTrigger
                    value="statistics"
                    className="h-12 rounded-2xl px-4 text-[11px] font-bold whitespace-nowrap text-gray-300 bg-gradient-to-r from-gray-700/60 to-gray-800/60 data-[state=active]:from-gradient-to-r data-[state=active]:from-blue-600/80 data-[state=active]:to-purple-600/80 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/30 transition-all duration-300 transform data-[state=active]:scale-105"
                  >
                    <span className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-orange-400"></span>
                      Statistics
                    </span>
                  </TabsTrigger>
                  <TabsTrigger
                    value="blockchain"
                    className="h-12 rounded-2xl px-4 text-[11px] font-bold whitespace-nowrap text-gray-300 bg-gradient-to-r from-gray-700/60 to-gray-800/60 data-[state=active]:from-gradient-to-r data-[state=active]:from-blue-600/80 data-[state=active]:to-purple-600/80 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/30 transition-all duration-300 transform data-[state=active]:scale-105"
                  >
                    <span className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-cyan-400"></span>
                      Blockchain
                    </span>
                  </TabsTrigger>
                  <TabsTrigger
                    value="explorer"
                    className="h-12 rounded-2xl px-4 text-[11px] font-bold whitespace-nowrap text-gray-300 bg-gradient-to-r from-gray-700/60 to-gray-800/60 data-[state=active]:from-gradient-to-r data-[state=active]:from-blue-600/80 data-[state=active]:to-purple-600/80 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/30 transition-all duration-300 transform data-[state=active]:scale-105"
                  >
                    <span className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-pink-400"></span>
                      TX Explorer
                    </span>
                  </TabsTrigger>
                  <TabsTrigger
                    value="bc-explorer"
                    className="h-12 rounded-2xl px-4 text-[11px] font-bold whitespace-nowrap text-yellow-300 bg-gradient-to-r from-yellow-600/40 to-orange-600/40 data-[state=active]:from-gradient-to-r data-[state=active]:from-yellow-500/80 data-[state=active]:to-orange-500/80 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-yellow-500/30 transition-all duration-300 transform data-[state=active]:scale-105"
                  >
                    <span className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-yellow-400"></span>
                      BC Explorer
                    </span>
                  </TabsTrigger>
                </div>
              </div>

              {/* Desktop/tablet: single-row scroll */}
              <div className="hidden sm:block overflow-x-auto scrollbar-hide -mx-3 px-3">
                <div className="flex min-w-max items-center gap-3 pb-1">
                  <TabsTrigger
                    value="overview"
                    className="h-12 rounded-2xl px-4 text-sm font-bold whitespace-nowrap text-gray-300 bg-gradient-to-r from-gray-700/60 to-gray-800/60 data-[state=active]:from-gradient-to-r data-[state=active]:from-blue-600/80 data-[state=active]:to-purple-600/80 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/30 transition-all duration-300 transform data-[state=active]:scale-105"
                  >
                    <span className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-blue-400"></span>
                      Overview
                    </span>
                  </TabsTrigger>
                  <TabsTrigger
                    value="send"
                    className="h-12 rounded-2xl px-4 text-sm font-bold whitespace-nowrap text-gray-300 bg-gradient-to-r from-gray-700/60 to-gray-800/60 data-[state=active]:from-gradient-to-r data-[state=active]:from-blue-600/80 data-[state=active]:to-purple-600/80 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/30 transition-all duration-300 transform data-[state=active]:scale-105"
                  >
                    <span className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-purple-400"></span>
                      Send
                    </span>
                  </TabsTrigger>
                  <TabsTrigger
                    value="receive"
                    className="h-12 rounded-2xl px-4 text-sm font-bold whitespace-nowrap text-gray-300 bg-gradient-to-r from-gray-700/60 to-gray-800/60 data-[state=active]:from-gradient-to-r data-[state=active]:from-blue-600/80 data-[state=active]:to-purple-600/80 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/30 transition-all duration-300 transform data-[state=active]:scale-105"
                  >
                    <span className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-green-400"></span>
                      Receive
                    </span>
                  </TabsTrigger>
                  <TabsTrigger
                    value="statistics"
                    className="h-12 rounded-2xl px-4 text-sm font-bold whitespace-nowrap text-gray-300 bg-gradient-to-r from-gray-700/60 to-gray-800/60 data-[state=active]:from-gradient-to-r data-[state=active]:from-blue-600/80 data-[state=active]:to-purple-600/80 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/30 transition-all duration-300 transform data-[state=active]:scale-105"
                  >
                    <span className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-orange-400"></span>
                      Statistics
                    </span>
                  </TabsTrigger>
                  <TabsTrigger
                    value="blockchain"
                    className="h-12 rounded-2xl px-4 text-sm font-bold whitespace-nowrap text-gray-300 bg-gradient-to-r from-gray-700/60 to-gray-800/60 data-[state=active]:from-gradient-to-r data-[state=active]:from-blue-600/80 data-[state=active]:to-purple-600/80 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/30 transition-all duration-300 transform data-[state=active]:scale-105"
                  >
                    <span className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-cyan-400"></span>
                      Blockchain
                    </span>
                  </TabsTrigger>
                  <TabsTrigger
                    value="explorer"
                    className="h-12 rounded-2xl px-4 text-sm font-bold whitespace-nowrap text-gray-300 bg-gradient-to-r from-gray-700/60 to-gray-800/60 data-[state=active]:from-gradient-to-r data-[state=active]:from-blue-600/80 data-[state=active]:to-purple-600/80 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-blue-500/30 transition-all duration-300 transform data-[state=active]:scale-105"
                  >
                    <span className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-pink-400"></span>
                      TX Explorer
                    </span>
                  </TabsTrigger>
                  <TabsTrigger
                    value="bc-explorer"
                    className="h-12 rounded-2xl px-4 text-sm font-bold whitespace-nowrap text-yellow-300 bg-gradient-to-r from-yellow-600/40 to-orange-600/40 data-[state=active]:from-gradient-to-r data-[state=active]:from-yellow-500/80 data-[state=active]:to-orange-500/80 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-yellow-500/30 transition-all duration-300 transform data-[state=active]:scale-105"
                  >
                    <span className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-yellow-400"></span>
                      BC Explorer
                    </span>
                  </TabsTrigger>
                </div>
              </div>
            </div>
          </TabsList>

          {/* Overview Tab */}
          <TabsContent value="overview" className="space-y-4 sm:space-y-6 mt-4 sm:mt-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
              <Card className="bg-gradient-to-br from-gray-800/80 to-gray-900/80 backdrop-blur-xl border-0 rounded-3xl shadow-2xl shadow-black/30 ring-2 ring-blue-500/20">
                <CardHeader className="pb-4 px-6 pt-6">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-white text-lg sm:text-xl font-bold bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">Available Balance</CardTitle>
                    <div className="p-2 bg-gradient-to-r from-green-500/20 to-emerald-500/20 rounded-xl border border-green-500/30">
                      <span className="text-green-400 text-xs font-semibold">WALLET</span>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="px-6 pb-6">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div className="text-3xl sm:text-4xl font-black text-white">
                      <span className="bg-gradient-to-r from-green-400 to-emerald-400 bg-clip-text text-transparent font-bold">
                        {getActiveWallet()?.balance.toFixed(8)}
                      </span>
                      <span className="text-gray-400 text-lg sm:text-xl ml-2">GSC</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 bg-green-400 rounded-full animate-pulse"></div>
                      <span className="text-green-400 text-sm font-medium">Active</span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="bg-gradient-to-br from-gray-800/80 to-gray-900/80 backdrop-blur-xl border-0 rounded-3xl shadow-2xl shadow-black/30 ring-2 ring-purple-500/20">
                <CardHeader className="pb-4 px-6 pt-6">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-white text-lg sm:text-xl font-bold bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent">Send GSC Coins</CardTitle>
                    <div className="p-2 bg-gradient-to-r from-blue-500/20 to-purple-500/20 rounded-xl border border-blue-500/30">
                      <Send className="w-4 h-4 text-blue-400" />
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-5 px-6 pb-6">
                  <div>
                    <Label className="text-gray-300 text-sm font-semibold mb-2 block">Recipient Address</Label>
                    <Input
                      value={sendAddress}
                      onChange={(e) => setSendAddress(e.target.value)}
                      placeholder="GSC1..."
                      className="bg-gray-700/50 border-gray-600/50 text-white h-12 rounded-2xl text-base focus:border-blue-500/50 focus:ring-2 focus:ring-blue-500/20 transition-all duration-200"
                    />
                  </div>
                  <div>
                    <Label className="text-gray-300 text-sm font-semibold mb-2 block">Amount</Label>
                    <Input
                      type="number"
                      value={sendAmount}
                      onChange={(e) => setSendAmount(e.target.value)}
                      placeholder="1.0"
                      className="bg-gray-700/50 border-gray-600/50 text-white h-12 rounded-2xl text-base focus:border-blue-500/50 focus:ring-2 focus:ring-blue-500/20 transition-all duration-200"
                    />
                  </div>
                  <Button onClick={handleSendTransaction} disabled={isSending} className="w-full bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 rounded-2xl h-12 text-base font-bold shadow-lg shadow-blue-500/25 transition-all duration-200 transform hover:scale-[1.02]">
                    {isSending ? (
                      <>
                        <div className="w-5 h-5 mr-3 animate-spin rounded-full border-2 border-white border-t-transparent"></div>
                        Sending...
                      </>
                    ) : (
                      <>
                        <Send className="w-5 h-5 mr-3" />
                        Send Transaction
                      </>
                    )}
                  </Button>
                </CardContent>
              </Card>
            </div>

            {/* Transaction History */}
            <Card className="bg-gray-800/50 backdrop-blur-sm border border-gray-700/60 rounded-2xl shadow-lg shadow-black/10 ring-1 ring-white/5">
              <CardHeader className="pb-4 px-4 sm:px-6 pt-6">
                <CardTitle className="text-white text-lg sm:text-xl font-semibold">Recent Transactions</CardTitle>
              </CardHeader>
              <CardContent className="px-4 sm:px-6 pb-6">
                <ScrollArea className="h-[250px] sm:h-[300px]">
                  {Array.isArray(transactionHistory) && transactionHistory.length > 0 ? (
                    <div className="space-y-3">
                      {transactionHistory.slice(0, 10).map((historyItem, index) => {
                        // Safety check to ensure historyItem and transaction exist
                        if (!historyItem || !historyItem.transaction || !historyItem.transaction.tx_id) {
                          console.warn("Invalid history item at index", index, historyItem);
                          return null;
                        }
                        
                        return (
                          <div 
                            key={historyItem.transaction.tx_id || index} 
                            className="flex justify-between items-center p-4 bg-gray-700/50 rounded-xl cursor-pointer hover:bg-gray-700/70 transition-all duration-200 border border-gray-600/30 hover:border-gray-600/50"
                            onClick={() => handleTransactionClick(historyItem)}
                          >
                            <div className="flex-1 min-w-0">
                              <div className="text-white font-medium mb-2 text-sm sm:text-base">
                                {historyItem.type === 'sent' ? 'Sent' : 'Received'}
                              </div>
                              <div className="font-mono text-blue-400 text-xs sm:text-sm break-all leading-relaxed">
                                {historyItem.transaction.tx_id}
                              </div>
                              <div className="text-gray-500 text-xs mt-2">
                                Click to view full details
                              </div>
                            </div>
                            <div className="text-right ml-4 shrink-0">
                              <div className={`font-medium text-sm sm:text-base ${historyItem.type === 'sent' ? 'text-red-400' : 'text-green-400'}`}>
                                {historyItem.amount > 0 ? '+' : ''}{(historyItem.amount || 0).toFixed(8)} GSC
                              </div>
                              <div className="text-gray-400 text-xs sm:text-sm mt-1">
                                {new Date((historyItem.timestamp || Date.now() / 1000) * 1000).toLocaleDateString()}
                              </div>
                            </div>
                          </div>
                        );
                      }).filter(item => item !== null)}
                    </div>
                  ) : (
                    <div className="text-center text-gray-400 py-12">
                      <div className="text-sm sm:text-base">No transactions found</div>
                    </div>
                  )}
                </ScrollArea>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Send Tab */}
            <TabsContent value="send" className="space-y-4 sm:space-y-6">
              <Card className="bg-gray-800/50 backdrop-blur-sm border border-gray-700/60 rounded-2xl shadow-lg shadow-black/10 ring-1 ring-white/5">
                <CardHeader className="pb-4 px-4 sm:px-6 pt-6">
                  <CardTitle className="text-white text-lg sm:text-xl font-semibold">Send GSC Coins</CardTitle>
                </CardHeader>
                <CardContent className="space-y-5 px-4 sm:px-6 pb-6">
                  <div>
                    <Label className="text-gray-300 text-sm font-medium mb-2 block">Pay To:</Label>
                    <Input
                      value={sendAddress}
                      onChange={(e) => setSendAddress(e.target.value)}
                      placeholder="GSC1..."
                      className="bg-gray-700/70 border-gray-600/60 text-white rounded-xl h-11 text-sm sm:text-base"
                    />
                  </div>
                  <div>
                    <Label className="text-gray-300 text-sm font-medium mb-2 block">Amount:</Label>
                    <Input
                      type="number"
                      value={sendAmount}
                      onChange={(e) => setSendAmount(e.target.value)}
                      placeholder="0.00000000"
                      className="bg-gray-700/70 border-gray-600/60 text-white rounded-xl h-11 text-sm sm:text-base"
                    />
                  </div>
                  <div>
                    <Label className="text-gray-300 text-sm font-medium mb-2 block">Fee (Minimum 0.1 GSC):</Label>
                    <Input
                      type="number"
                      step="0.1"
                      min="0.1"
                      value={sendFee}
                      onChange={(e) => setSendFee(e.target.value)}
                      className="bg-gray-700/70 border-gray-600/60 text-white rounded-xl h-11 text-sm sm:text-base"
                      placeholder="0.1"
                    />
                  </div>
                  <Button onClick={handleSendTransaction} disabled={isSending} className="w-full bg-blue-600 hover:bg-blue-700 rounded-xl h-11 text-sm sm:text-base font-medium">
                    {isSending ? (
                      <>
                        <div className="w-4 h-4 mr-2 animate-spin rounded-full border-2 border-white border-t-transparent"></div>
                        Sending...
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4 mr-2" />
                        Send Transaction
                      </>
                    )}
                  </Button>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Receive Tab */}
            <TabsContent value="receive" className="space-y-4 sm:space-y-6">
              <Card className="bg-gray-800/50 backdrop-blur-sm border border-gray-700/60 rounded-2xl shadow-lg shadow-black/10 ring-1 ring-white/5">
                <CardHeader className="pb-4 px-4 sm:px-6 pt-6">
                  <CardTitle className="text-white text-lg sm:text-xl font-semibold">Your Address</CardTitle>
                </CardHeader>
                <CardContent className="space-y-5 px-4 sm:px-6 pb-6">
                  <div className="p-4 sm:p-5 bg-gray-700/50 rounded-xl border border-gray-600/30">
                    <div className="font-mono text-xs sm:text-sm break-all text-white leading-relaxed">
                      {getActiveWallet()?.address}
                    </div>
                  </div>
                  <div className="text-xs sm:text-sm text-gray-300 leading-relaxed">
                    Follow on linkedin and messege your receiving addresss and get 1 gsc.
                  </div>
                  <Button onClick={copyAddress} className="w-full bg-blue-600 hover:bg-blue-700 rounded-xl h-11 text-sm sm:text-base font-medium">
                    <Copy className="w-4 h-4 mr-2" />
                    Copy Address
                  </Button>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Statistics Tab */}
            <TabsContent value="statistics" className="space-y-4 sm:space-y-6">
              <div className="grid grid-cols-1 gap-4 sm:gap-6">
                <Card className="bg-gradient-to-br from-gray-800/80 to-gray-900/80 backdrop-blur-xl border-0 rounded-3xl shadow-2xl shadow-black/30 ring-2 ring-orange-500/20">
                  <CardHeader className="pb-4 px-6 pt-6">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-white text-lg sm:text-xl font-bold bg-gradient-to-r from-orange-400 to-red-400 bg-clip-text text-transparent">Network Statistics</CardTitle>
                      <div className="p-2 bg-gradient-to-r from-orange-500/20 to-red-500/20 rounded-xl border border-orange-500/30">
                        <span className="text-orange-400 text-xs font-semibold">STATS</span>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4 px-6 pb-6">
                    <div className="flex justify-between items-center p-4 bg-gray-700/30 rounded-2xl">
                      <span className="text-gray-300 text-sm sm:text-base font-medium">Total Blocks:</span>
                      <span className="text-white font-bold text-sm sm:text-base">{blockchainStats.totalBlocks}</span>
                    </div>
                    <div className="flex justify-between items-center p-4 bg-gray-700/30 rounded-2xl">
                      <span className="text-gray-300 text-sm sm:text-base font-medium">Total Supply:</span>
                      <span className="text-white font-bold text-sm sm:text-base text-right">{blockchainStats.totalSupply.toLocaleString()} GSC</span>
                    </div>
                    <div className="flex justify-between items-center p-4 bg-gray-700/30 rounded-2xl">
                      <span className="text-gray-300 text-sm sm:text-base font-medium">Network Status:</span>
                      <Badge className="bg-gradient-to-r from-green-600 to-emerald-600 text-xs sm:text-sm px-4 py-2 rounded-full font-bold shadow-lg shadow-green-500/30">Online</Badge>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            {/* Blockchain Tab */}
            <TabsContent value="blockchain" className="space-y-4 sm:space-y-6">
              <Card className="bg-gradient-to-br from-gray-800/80 to-gray-900/80 backdrop-blur-xl border-0 rounded-3xl shadow-2xl shadow-black/30 ring-2 ring-cyan-500/20">
                <CardHeader className="pb-4 px-6 pt-6">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-white text-lg sm:text-xl font-bold bg-gradient-to-r from-cyan-400 to-blue-400 bg-clip-text text-transparent">Imported Blockchain Information</CardTitle>
                    <div className="p-2 bg-gradient-to-r from-cyan-500/20 to-blue-500/20 rounded-xl border border-cyan-500/30">
                      <span className="text-cyan-400 text-xs font-semibold">CHAIN</span>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4 px-6 pb-6">
                  <div className="flex justify-between items-center p-4 bg-gray-700/30 rounded-2xl">
                    <span className="text-gray-300 text-sm sm:text-base font-medium">Chain Length:</span>
                    <span className="text-white font-bold text-sm sm:text-base">{blockchainStats.totalBlocks}</span>
                  </div>
                  <div className="flex justify-between items-center p-4 bg-gray-700/30 rounded-2xl">
                    <span className="text-gray-300 text-sm sm:text-base font-medium">Pending Transactions:</span>
                    <span className="text-white font-bold text-sm sm:text-base">{blockchainStats.pendingTransactions}</span>
                  </div>
                  <div className="flex justify-between items-center p-4 bg-gray-700/30 rounded-2xl">
                    <span className="text-gray-300 text-sm sm:text-base font-medium">Total Wallets:</span>
                    <span className="text-white font-bold text-sm sm:text-base">{wallets.length}</span>
                  </div>
                  <div className="flex justify-between items-center p-4 bg-gray-700/30 rounded-2xl">
                    <span className="text-gray-300 text-sm sm:text-base font-medium">Blockchain Status:</span>
                    <Badge className="bg-green-600 px-3 py-1 rounded-full text-xs sm:text-sm">Imported & Active</Badge>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* TX Explorer Tab */}
            <TabsContent value="explorer" className="space-y-4 sm:space-y-6">
              <Card className="bg-gray-800/50 backdrop-blur-sm border border-gray-700/60 rounded-2xl shadow-lg shadow-black/10 ring-1 ring-white/5">
                <CardHeader className="pb-4 px-4 sm:px-6 pt-6">
                  <CardTitle className="text-white text-lg sm:text-xl font-semibold">Transaction Explorer</CardTitle>
                </CardHeader>
                <CardContent className="px-4 sm:px-6 pb-6">
                  <div className="space-y-5">
                    <div>
                      <Input
                        placeholder="Enter transaction ID..."
                        value={searchTxId}
                        onChange={(e) => setSearchTxId(e.target.value)}
                        className="bg-gray-700/70 border-gray-600/60 text-white rounded-xl h-11 text-sm sm:text-base"
                        onKeyPress={(e) => e.key === 'Enter' && handleSearchTransaction()}
                      />
                    </div>
                    <Button onClick={handleSearchTransaction} className="w-full bg-blue-600 hover:bg-blue-700 rounded-xl h-11 text-sm sm:text-base font-medium">
                      Search Transaction
                    </Button>
                    
                    {searchError && (
                      <div className="p-4 bg-red-500/20 border border-red-500/50 rounded-xl text-red-400 text-sm">
                        {searchError}
                      </div>
                    )}
                    
                    {searchResult && (
                      <Card className="bg-gray-700/50 backdrop-blur-sm border border-gray-600/60 rounded-2xl shadow-lg shadow-black/10">
                        <CardHeader className="pb-4 px-4 sm:px-6 pt-6">
                          <CardTitle className="text-white text-lg font-semibold">Transaction Details</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4 px-4 sm:px-6 pb-6">
                          <div className="grid grid-cols-1 gap-4">
                            <div className="p-4 bg-gray-600/50 rounded-xl border border-gray-500/30">
                              <Label className="text-gray-300 text-sm font-medium mb-2 block">Transaction ID:</Label>
                              <div className="flex items-start gap-2">
                                <div className="font-mono text-white text-sm break-all bg-gray-800/50 p-3 rounded-lg flex-1 leading-relaxed">
                                  {searchResult.tx_id}
                                </div>
                                <Button 
                                  size="sm" 
                                  onClick={() => {
                                    navigator.clipboard.writeText(searchResult.tx_id);
                                    toast({
                                      title: "Transaction ID Copied",
                                      description: "Transaction ID copied to clipboard",
                                    });
                                  }}
                                  className="shrink-0 rounded-lg h-9 w-9 p-0"
                                >
                                  <Copy className="w-4 h-4" />
                                </Button>
                              </div>
                            </div>
                            
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              <div className="p-4 bg-gray-600/50 rounded-xl border border-gray-500/30">
                                <Label className="text-gray-300 text-sm font-medium mb-2 block">From:</Label>
                                <div className="font-mono text-white text-xs sm:text-sm break-all leading-relaxed bg-gray-800/30 p-2 rounded-lg">
                                  {searchResult.sender}
                                </div>
                              </div>
                              <div className="p-4 bg-gray-600/50 rounded-xl border border-gray-500/30">
                                <Label className="text-gray-300 text-sm font-medium mb-2 block">To:</Label>
                                <div className="font-mono text-white text-xs sm:text-sm break-all leading-relaxed bg-gray-800/30 p-2 rounded-lg">
                                  {searchResult.receiver}
                                </div>
                              </div>
                            </div>
                            
                            <div className="grid grid-cols-2 gap-4">
                              <div className="p-4 bg-gray-600/50 rounded-xl border border-gray-500/30">
                                <Label className="text-gray-300 text-sm font-medium mb-2 block">Amount:</Label>
                                <div className="text-white font-medium text-sm sm:text-base">
                                  {searchResult.amount?.toFixed(8)} GSC
                                </div>
                              </div>
                              <div className="p-4 bg-gray-600/50 rounded-xl border border-gray-500/30">
                                <Label className="text-gray-300 text-sm font-medium mb-2 block">Fee:</Label>
                                <div className="text-white font-medium text-sm sm:text-base">
                                  {searchResult.fee?.toFixed(8)} GSC
                                </div>
                              </div>
                            </div>
                            
                            <div className="grid grid-cols-2 gap-4">
                              <div className="p-4 bg-gray-600/50 rounded-xl border border-gray-500/30">
                                <Label className="text-gray-300 text-sm font-medium mb-2 block">Block Index:</Label>
                                <div className="text-white font-medium text-sm sm:text-base">
                                  {searchResult.blockIndex}
                                </div>
                              </div>
                              <div className="p-4 bg-gray-600/50 rounded-xl border border-gray-500/30">
                                <Label className="text-gray-300 text-sm font-medium mb-2 block">Timestamp:</Label>
                                <div className="text-white text-sm sm:text-base">
                                  {searchResult.timestamp ? new Date(searchResult.timestamp * 1000).toLocaleString() : 'N/A'}
                                </div>
                              </div>
                            </div>
                            
                            <div className="p-4 bg-gray-600/50 rounded-xl border border-gray-500/30">
                              <Label className="text-gray-300 text-sm font-medium mb-2 block">Signature:</Label>
                              <div className="font-mono text-white text-xs break-all leading-relaxed bg-gray-800/30 p-3 rounded-lg">
                                {searchResult.signature || 'N/A'}
                              </div>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    )}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* BC Explorer Tab */}
            <TabsContent value="bc-explorer" className="space-y-4 sm:space-y-6">
              <Card className="bg-gray-800/50 backdrop-blur-sm border border-gray-700/60 rounded-2xl shadow-lg shadow-black/10 ring-1 ring-white/5">
                <CardHeader className="pb-4 px-4 sm:px-6 pt-6">
                  <CardTitle className="text-white text-lg sm:text-xl font-semibold text-yellow-400">Blockchain Explorer</CardTitle>
                </CardHeader>
                <CardContent className="px-4 sm:px-6 pb-6">
                  <div className="space-y-5">
                    <div className="p-4 bg-yellow-500/10 border border-yellow-500/30 rounded-xl">
                      <h3 className="text-yellow-400 font-semibold mb-2 text-sm sm:text-base">Imported Blockchain Data</h3>
                      <p className="text-gray-300 text-sm leading-relaxed">
                        This blockchain explorer shows data from your imported blockchain file.
                        All balances and transactions reflect the imported state.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="p-4 bg-gray-700/50 rounded-xl border border-gray-600/30">
                        <div className="text-sm text-gray-400 mb-1">Latest Block</div>
                        <div className="text-white font-mono text-sm sm:text-base">#{blockchainStats.totalBlocks - 1}</div>
                      </div>
                      <div className="p-4 bg-gray-700/50 rounded-xl border border-gray-600/30">
                        <div className="text-sm text-gray-400 mb-1">Network Hash Rate</div>
                        <div className="text-white text-sm sm:text-base">Active</div>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
        </Tabs>
      ) : (
        <div className="text-center py-16">
          <div className="max-w-md mx-auto">
            <h2 className="text-2xl font-bold text-white mb-4">Welcome to GSC Wallet</h2>
            <p className="text-gray-400 mb-8 text-lg">
              Get started with your GSC (Golden Silver Coin) cryptocurrency wallet
            </p>
            
            <div className="bg-gray-800/50 border border-gray-700 rounded-lg p-6 mb-8">
              <h3 className="text-white font-semibold mb-4">Choose your option:</h3>
              <div className="space-y-4">
                <Button 
                  onClick={() => setShowCreateWallet(true)} 
                  className="w-full bg-blue-600 hover:bg-blue-700 py-3 text-lg"
                >
                  <Plus className="w-5 h-5 mr-2" />
                  Create New Wallet
                </Button>
                <div className="text-gray-500 text-sm">or</div>
                <Button 
                  variant="outline" 
                  onClick={() => setShowRestoreWallet(true)}
                  className="w-full border-gray-600 hover:bg-gray-700 py-3 text-lg"
                >
                  <Upload className="w-5 h-5 mr-2" />
                  Import Existing Wallet
                </Button>
              </div>
            </div>
            
            <div className="text-gray-500 text-sm">
              <p>Secure • Private • Easy to Use</p>
            </div>
          </div>
        </div>
      )}
      {/* Create Wallet Dialog */}
      <Dialog open={showCreateWallet} onOpenChange={setShowCreateWallet}>
        <DialogContent className="bg-gray-800 border-gray-700">
          <DialogHeader>
            <DialogTitle className="text-white">Create New Wallet</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label className="text-gray-300">Wallet Name:</Label>
              <Input
                value={walletName}
                onChange={(e) => setWalletName(e.target.value)}
                placeholder="Enter wallet name..."
                className="bg-gray-700 border-gray-600 text-white"
              />
            </div>
            <div className="flex gap-2">
              <Button onClick={handleCreateWallet} className="flex-1">Create Wallet</Button>
              <Button variant="outline" onClick={() => setShowCreateWallet(false)}>Cancel</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit Wallet Name Dialog */}
      <Dialog open={showEditWalletName} onOpenChange={setShowEditWalletName}>
        <DialogContent className="bg-gray-800 border-gray-700">
          <DialogHeader>
            <DialogTitle className="text-white">Edit Wallet Name</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label className="text-gray-300">Current Name:</Label>
              <Input
                value={getActiveWallet()?.name || ""}
                disabled
                className="bg-gray-700 border-gray-600 text-white mb-3"
              />
            </div>
            <div>
              <Label className="text-gray-300">New Name:</Label>
              <Input
                value={editWalletName}
                onChange={(e) => setEditWalletName(e.target.value)}
                placeholder="Enter new wallet name..."
                className="bg-gray-700 border-gray-600 text-white"
              />
            </div>
            <div className="flex gap-2">
              <Button onClick={handleEditWalletName} className="flex-1">Update Name</Button>
              <Button variant="outline" onClick={() => {
                setShowEditWalletName(false);
                setEditWalletName("");
              }}>Cancel</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Import/Restore Wallet Dialog */}
      <Dialog open={showRestoreWallet} onOpenChange={setShowRestoreWallet}>
        <DialogContent className="bg-gray-800 border-gray-700">
          <DialogHeader>
            <DialogTitle className="text-white">Import/Restore Wallet</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label className="text-gray-300">Select Wallet Backup File:</Label>
              <Input
                type="file"
                accept=".json,.backup"
                onChange={handleRestoreWallet}
                className="bg-gray-700 border-gray-600 text-white"
              />
            </div>
            <div className="text-sm text-gray-400">
              Select a wallet backup file (.json or .backup) to import your wallet.
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setShowRestoreWallet(false)} className="flex-1">Cancel</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Name Conflict Dialog */}
      <Dialog open={showNameConflict} onOpenChange={setShowNameConflict}>
        <DialogContent className="bg-gray-800 border-gray-700">
          <DialogHeader>
            <DialogTitle className="text-white">Wallet Name Conflict</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="text-gray-300">
              A wallet with the name "{conflictWalletName}" already exists. Please enter a new name:
            </div>
            <div>
              <Label className="text-gray-300">New Wallet Name:</Label>
              <Input
                value={newWalletName}
                onChange={(e) => setNewWalletName(e.target.value)}
                placeholder="Enter new wallet name..."
                className="bg-gray-700 border-gray-600 text-white"
              />
            </div>
            <div className="flex gap-2">
              <Button onClick={handleNameConflictResolve} className="flex-1">Import with New Name</Button>
              <Button variant="outline" onClick={() => setShowNameConflict(false)}>Cancel</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Backup Wallet Dialog */}
      <Dialog open={showBackupWallet} onOpenChange={setShowBackupWallet}>
        <DialogContent className="bg-gray-800 border-gray-700">
          <DialogHeader>
            <DialogTitle className="text-white">Backup Wallet</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="text-gray-300">
              Create a backup of your wallet "{getActiveWallet()?.name || ""}". This will download a JSON file containing your wallet data.
            </div>
            <div className="p-3 bg-yellow-500/10 border border-yellow-500/30 rounded">
              <div className="text-yellow-400 text-sm font-medium">Important:</div>
              <div className="text-gray-300 text-sm">
                Keep your wallet backup file secure. Anyone with access to this file can access your wallet.
              </div>
            </div>
            <div className="flex gap-2">
              <Button onClick={handleBackupWallet} className="flex-1">Download Backup</Button>
              <Button variant="outline" onClick={() => setShowBackupWallet(false)}>Cancel</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Private Key Dialog */}
      <Dialog open={showPrivateKey} onOpenChange={setShowPrivateKey}>
        <DialogContent className="bg-gray-800 border-gray-700">
          <DialogHeader>
            <DialogTitle className="text-white">Private Key</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="text-gray-300">
              Private key for wallet "{getActiveWallet()?.name || ""}":
            </div>
            <div className="p-4 bg-gray-700 rounded font-mono text-sm break-all text-white">
              {getActiveWallet()?.private_key || "No private key available"}
            </div>
            <div className="p-3 bg-red-500/10 border border-red-500/30 rounded">
              <div className="text-red-400 text-sm font-medium">Warning:</div>
              <div className="text-gray-300 text-sm">
                Never share your private key with anyone. Anyone with your private key can access your wallet.
              </div>
            </div>
            <div className="flex gap-2">
              <Button 
                onClick={() => {
                  const wallet = getActiveWallet();
                  if (wallet) {
                    navigator.clipboard.writeText(wallet.private_key);
                    toast({
                      title: "Copied",
                      description: "Private key copied to clipboard",
                    });
                  }
                }} 
                className="flex-1"
              >
                Copy Private Key
              </Button>
              <Button variant="outline" onClick={() => setShowPrivateKey(false)}>Close</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Paper Wallet Dialog */}
      <Dialog open={showPaperWallet} onOpenChange={setShowPaperWallet}>
        <DialogContent className="bg-gray-800 border-gray-700">
          <DialogHeader>
            <DialogTitle className="text-white">Generate Paper Wallet</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="text-gray-300">
              Generate a new paper wallet for offline storage:
            </div>
            <div className="text-sm text-gray-400">
              This feature will create a new wallet with printable keys for secure offline storage.
            </div>
            <div className="flex gap-2">
              <Button 
                onClick={async () => {
                  // Generate new wallet for paper storage
                  const paperWallet = await gscBlockchainService.createWallet(`Paper_${Date.now()}`);
                  
                  // Create printable content
                  const printContent = `
VAGS Paper Wallet
=================
Wallet Name: ${paperWallet.name}
Address: ${paperWallet.address}
Private Key: ${paperWallet.private_key}
Public Key: ${paperWallet.public_key}
Created: ${new Date().toLocaleString()}

IMPORTANT: Keep this paper wallet secure and private!
`;
                  
                  // Open print dialog
                  const printWindow = window.open('', '_blank');
                  if (printWindow) {
                    printWindow.document.write(`<pre style="font-family: monospace; white-space: pre-wrap;">${printContent}</pre>`);
                    printWindow.document.close();
                    printWindow.print();
                  }
                  
                  toast({
                    title: "Paper Wallet Generated",
                    description: `Paper wallet created: ${paperWallet.name}`,
                  });
                  
                  setShowPaperWallet(false);
                }} 
                className="flex-1"
              >
                Generate & Print
              </Button>
              <Button variant="outline" onClick={() => setShowPaperWallet(false)}>Cancel</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Transaction Details Dialog */}
      <Dialog open={showTransactionDetails} onOpenChange={setShowTransactionDetails}>
        <DialogContent className="bg-gray-800 border-gray-700 max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-white">Transaction Details</DialogTitle>
          </DialogHeader>
          {selectedTransaction && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4">
                <div className="p-4 bg-gray-700 rounded">
                  <Label className="text-gray-300 text-sm">Transaction ID:</Label>
                  <div className="flex items-center gap-2 mt-1">
                    <div className="font-mono text-white text-sm break-all bg-gray-600 p-2 rounded flex-1">
                      {selectedTransaction.tx_id}
                    </div>
                    <Button size="sm" onClick={copyTransactionId} className="shrink-0">
                      <Copy className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-4 bg-gray-700 rounded">
                    <Label className="text-gray-300 text-sm">From:</Label>
                    <div className="font-mono text-white text-sm break-all mt-1">
                      {selectedTransaction.sender}
                    </div>
                  </div>
                  <div className="p-4 bg-gray-700 rounded">
                    <Label className="text-gray-300 text-sm">To:</Label>
                    <div className="font-mono text-white text-sm break-all mt-1">
                      {selectedTransaction.receiver}
                    </div>
                  </div>
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-4 bg-gray-700 rounded">
                    <Label className="text-gray-300 text-sm">Amount:</Label>
                    <div className="text-white font-medium mt-1">
                      {selectedTransaction.amount?.toFixed(8)} GSC
                    </div>
                  </div>
                  <div className="p-4 bg-gray-700 rounded">
                    <Label className="text-gray-300 text-sm">Fee:</Label>
                    <div className="text-white font-medium mt-1">
                      {selectedTransaction.fee?.toFixed(8)} GSC
                    </div>
                  </div>
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-4 bg-gray-700 rounded">
                    <Label className="text-gray-300 text-sm">Timestamp:</Label>
                    <div className="text-white text-sm mt-1">
                      {selectedTransaction.timestamp ? new Date(selectedTransaction.timestamp * 1000).toLocaleString() : 'N/A'}
                    </div>
                  </div>
                  <div className="p-4 bg-gray-700 rounded">
                    <Label className="text-gray-300 text-sm">Signature:</Label>
                    <div className="font-mono text-white text-xs break-all mt-1">
                      {selectedTransaction.signature || 'N/A'}
                    </div>
                  </div>
                </div>
              </div>
              
              <div className="flex gap-2 pt-4">
                <Button onClick={() => setShowTransactionDetails(false)} className="flex-1">
                  Close
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default GSCFullWallet;
