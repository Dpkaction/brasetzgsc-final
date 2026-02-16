import { ArrowRight, Shield, Zap, Globe, Upload, RefreshCw, Lock, Key, Coins, History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useNavigate } from "react-router-dom";
import { useState, useEffect } from "react";
import { gscBlockchainService } from "@/services/gscBlockchain";
import AdminUploadHistory from "@/components/AdminUploadHistory";

interface HeroSectionProps {
  showAdminPanel?: boolean;
  setShowAdminPanel?: (show: boolean) => void;
}

const HeroSection = ({ showAdminPanel: externalShowAdminPanel, setShowAdminPanel: externalSetShowAdminPanel }: HeroSectionProps) => {
  const navigate = useNavigate();
  const [internalShowAdminPanel, setInternalShowAdminPanel] = useState(false);
  
  // Use external state if provided, otherwise use internal state
  const showAdminPanel = externalShowAdminPanel !== undefined ? externalShowAdminPanel : internalShowAdminPanel;
  const setShowAdminPanel = externalSetShowAdminPanel || setInternalShowAdminPanel;
  const [adminUsername, setAdminUsername] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);
  const [showUploadHistory, setShowUploadHistory] = useState(false);

  // Clear blockchain refresh flag when component mounts (user is on home page)
  useEffect(() => {
    sessionStorage.removeItem('blockchain_refreshed_on_wallet_access');
    console.log('Cleared blockchain refresh flag - user is on home page');
  }, []);

  // Fixed admin credentials - the hash corresponds to "brasetz"
  const ADMIN_PASSWORD_HASH = "0e32adf1ba847387263cddbe4142a242536b49a92304314baf13da2683d8f999";

  // SHA256 hash function
  const sha256 = async (message: string) => {
    const msgBuffer = new TextEncoder().encode(message);
    const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    return hashHex;
  };

  const handleAdminLogin = async () => {
    try {
      // Accept the hash directly as password (no hashing)
      const enteredPassword = adminPassword.trim();
      
      // Username must be "brasetz" and password must match the hash exactly
      if (adminUsername === "brasetz" && enteredPassword === ADMIN_PASSWORD_HASH) {
        setIsAdminAuthenticated(true);
        const toast = (await import("@/hooks/use-toast")).toast;
        toast({
          title: "Admin Access Granted",
          description: `Welcome brasetz! Admin access approved.`,
        });
      } else {
        const toast = (await import("@/hooks/use-toast")).toast;
        toast({
          title: "Access Denied",
          description: "Invalid username or password",
          variant: "destructive",
        });
      }
    } catch (error) {
      const toast = (await import("@/hooks/use-toast")).toast;
      toast({
        title: "Authentication Error",
        description: "Failed to authenticate",
        variant: "destructive",
      });
    }
  };

  const handleUploadCurrentBlockchain = async () => {
    try {
      // Get current blockchain data from localStorage
      const currentData = localStorage.getItem('gsc_blockchain_data');
      if (!currentData) {
        throw new Error("No blockchain data found locally");
      }
      
      const blockchainData = JSON.parse(currentData);
      const { multiBlockchainService } = await import("@/services/multiBlockchainService");
      
      const success = await multiBlockchainService.uploadBlockchain(
        blockchainData, 
        `Current_Blockchain_${new Date().toISOString().split('T')[0]}`
      );
      
      if (success) {
        const toast = (await import("@/hooks/use-toast")).toast;
        toast({
          title: "Blockchain Uploaded",
          description: "Current blockchain uploaded to server. All users will get this update.",
        });
      }
    } catch (error) {
      const toast = (await import("@/hooks/use-toast")).toast;
      toast({
        title: "Upload Failed",
        description: "Failed to upload blockchain to server",
        variant: "destructive",
      });
    }
  };

  const handleUploadFromFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      // Validate file size (max 10MB)
      if (file.size > 10 * 1024 * 1024) {
        throw new Error("File too large. Maximum size is 10MB.");
      }

      // Validate file type
      if (!file.name.endsWith('.json') && !file.name.endsWith('.blockchain')) {
        throw new Error("Invalid file type. Please select a .json or .blockchain file.");
      }

      const text = await file.text();
      
      // Validate JSON format
      let blockchainData;
      try {
        blockchainData = JSON.parse(text);
      } catch (parseError) {
        throw new Error("Invalid JSON format. Please check your file.");
      }
      
      // Validate that it's a proper blockchain file with your format
      if (!blockchainData.chain || !Array.isArray(blockchainData.chain)) {
        throw new Error("Invalid blockchain file: missing 'chain' array");
      }
      
      if (!blockchainData.balances || typeof blockchainData.balances !== 'object') {
        throw new Error("Invalid blockchain file: missing 'balances' object");
      }

      // Validate chain structure
      if (blockchainData.chain.length === 0) {
        throw new Error("Blockchain chain is empty");
      }

      // Ensure required fields exist with defaults
      const processedData = {
        chain: blockchainData.chain,
        balances: blockchainData.balances,
        mempool: blockchainData.mempool || [],
        pending_transactions: blockchainData.mempool || [],
        difficulty: blockchainData.difficulty || 4,
        mining_reward: blockchainData.mining_reward || 50,
        total_supply: blockchainData.current_supply || blockchainData.total_supply || 21750000000000
      };

      console.log("Uploading blockchain file with data:", {
        blocks: processedData.chain.length,
        wallets: Object.keys(processedData.balances).length,
        difficulty: processedData.difficulty,
        mining_reward: processedData.mining_reward
      });

      // Upload the processed data to server
      const { multiBlockchainService } = await import("@/services/multiBlockchainService");
      
      // Check if service is online
      if (!multiBlockchainService.isServiceOnline()) {
        throw new Error("Cannot connect to Supabase server. Please check your internet connection.");
      }

      const success = await multiBlockchainService.uploadBlockchain(processedData, file.name);
      
      if (success) {
        const toast = (await import("@/hooks/use-toast")).toast;
        toast({
          title: "Blockchain File Uploaded Successfully",
          description: `Uploaded ${processedData.chain.length} blocks. All users will get this update automatically.`,
        });
      } else {
        throw new Error("Upload failed. Please try again.");
      }
      
      // Clear the file input
      event.target.value = '';
      
    } catch (error) {
      console.error("File upload error:", error);
      
      const toast = (await import("@/hooks/use-toast")).toast;
      const errorMessage = error instanceof Error ? error.message : "Unknown error occurred";
      
      toast({
        title: "Upload Failed",
        description: `${errorMessage}`,
        variant: "destructive",
      });
      
      // Show additional error handling options
      setTimeout(() => {
        if (confirm(`Upload failed: ${errorMessage}\n\nWould you like to go back to the home page?`)) {
          window.location.href = '/';
        }
      }, 3000);
      
      // Clear the file input
      event.target.value = '';
    }
  };

  return (
    <section className="relative min-h-screen flex items-center justify-center overflow-hidden pt-16 sm:pt-20">
      {/* Background Effects */}
      <div className="absolute inset-0 bg-hero-pattern" />
      <div className="absolute top-1/4 left-1/4 w-48 h-48 sm:w-80 sm:h-80 lg:w-96 lg:h-96 bg-gold/5 rounded-full blur-3xl animate-float" />
      <div className="absolute bottom-1/4 right-1/4 w-40 h-40 sm:w-64 sm:h-64 lg:w-80 lg:h-80 bg-silver/5 rounded-full blur-3xl animate-float delay-300" />
      
      {/* Grid Pattern Overlay */}
      <div 
        className="absolute inset-0 opacity-[0.02]"
        style={{
          backgroundImage: `linear-gradient(hsl(var(--gold)) 1px, transparent 1px),
                           linear-gradient(90deg, hsl(var(--gold)) 1px, transparent 1px)`,
          backgroundSize: '50px 50px'
        }}
      />

      <div className="container mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="max-w-4xl mx-auto text-center space-y-6 sm:space-y-8">
          {/* Badge */}
          <div className="inline-flex items-center gap-2 px-3 sm:px-4 py-2 rounded-full glass-card-gold animate-fade-in-up">
            <div className="w-2 h-2 rounded-full bg-gold animate-pulse" />
            <span className="text-xs sm:text-sm text-gold font-medium">The Future of Sound Money</span>
          </div>

          {/* Main Headline */}
          <div className="space-y-3 sm:space-y-4 animate-fade-in-up delay-100">
            <h1 className="font-display text-3xl sm:text-4xl md:text-5xl lg:text-6xl xl:text-7xl font-bold leading-tight">
              <span className="text-gradient-gold block sm:inline">1BGSC = 1gram gold</span>
              <br className="hidden sm:block" />
              <span className="text-gradient-silver block sm:inline">8 gram silver</span>
            </h1>
            <p className="text-lg sm:text-xl md:text-2xl text-muted-foreground max-w-2xl mx-auto leading-relaxed px-2">
              The sustainable digital metal standard for the next century. Backed by real precious metals. One step process to do transaction with GSC coin globally.
            </p>
          </div>

          {/* CTA Buttons */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4 animate-fade-in-up delay-200 px-4">
            <Button
              className="btn-gold group w-full sm:w-auto px-6 sm:px-8 py-4 sm:py-6 text-base sm:text-lg"
              onClick={() => navigate("/wallet")}
            >
              Access Wallet
              <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5 ml-2 group-hover:translate-x-1 transition-transform" />
            </Button>
            <Button
              className="btn-silver w-full sm:w-auto px-6 sm:px-8 py-4 sm:py-6 text-base sm:text-lg"
              onClick={() => navigate("/whitepaper")}
            >
              Read Whitepaper
            </Button>
          </div>

          {/* WhatsApp Community Link */}
          <div className="animate-fade-in-up delay-300 px-4">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full glass-card-gold">
              <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
              <span className="text-sm text-gold font-medium">
                Join our core community - 
                <a 
                  href="https://chat.whatsapp.com/L9OHYAl4UYtF2Um8pc79Gj" 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="ml-1 underline hover:text-gold/80 transition-colors"
                >
                  Group
                </a>
              </span>
            </div>
          </div>

          {/* Wallet Access Section */}
          <div className="mt-8 sm:mt-12 animate-fade-in-up delay-300 px-4">
            <div className="glass-card-gold p-6 sm:p-8 rounded-2xl max-w-3xl mx-auto">
              <h2 className="font-display text-xl sm:text-2xl font-bold text-gradient-gold mb-6 text-center">
                Get Started with GSC Wallet
              </h2>
              <div className="grid md:grid-cols-3 gap-4 sm:gap-6">
                {/* Point 1: Access Wallet */}
                <div className="text-center space-y-3">
                  <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-gold/20 flex items-center justify-center mx-auto">
                    <Lock className="w-6 h-6 sm:w-7 sm:h-7 text-gold" />
                  </div>
                  <h3 className="font-semibold text-foreground text-sm sm:text-base">
                    Access Wallet Section
                  </h3>
                  <p className="text-muted-foreground text-xs sm:text-sm leading-relaxed">
                    Securely access your existing GSC wallet with your Login ID and credentials. Full control over your digital assets.
                  </p>
                </div>

                {/* Point 2: Create Wallet */}
                <div className="text-center space-y-3">
                  <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-gold/20 flex items-center justify-center mx-auto">
                    <Key className="w-6 h-6 sm:w-7 sm:h-7 text-gold" />
                  </div>
                  <h3 className="font-semibold text-foreground text-sm sm:text-base">
                    Create a Wallet If Not Have
                  </h3>
                  <p className="text-muted-foreground text-xs sm:text-sm leading-relaxed">
                    Don't have a wallet yet? Create your non-custodial GSC wallet instantly with private key generation and seed phrase backup.
                  </p>
                </div>

                {/* Point 3: Download Backup */}
                <div className="text-center space-y-3">
                  <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-gold/20 flex items-center justify-center mx-auto">
                    <Shield className="w-6 h-6 sm:w-7 sm:h-7 text-gold" />
                  </div>
                  <h3 className="font-semibold text-foreground text-sm sm:text-base">
                    Download Backup Immediately
                  </h3>
                  <p className="text-muted-foreground text-xs sm:text-sm leading-relaxed">
                    Download and backup your wallet keys immediately. Never lose access to your funds with secure paper wallet and backup options.
                  </p>
                </div>
              </div>

              {/* Additional CTA */}
              <div className="mt-6 sm:mt-8 text-center">
                <Button
                  className="btn-gold group px-6 sm:px-8 py-3 sm:py-4 text-sm sm:text-base"
                  onClick={() => navigate("/wallet")}
                >
                  Get Started Now
                  <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5 ml-2 group-hover:translate-x-1 transition-transform" />
                </Button>
              </div>
            </div>
          </div>

        {/* Admin Panel Modal */}
        {showAdminPanel && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-2 sm:p-4">
            <div className="bg-gray-900 border border-gray-700 rounded-lg p-4 sm:p-6 max-w-4xl sm:max-w-5xl w-full mx-2 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base sm:text-lg font-semibold text-red-400">Admin Access</h3>
                <Button
                  onClick={() => setShowAdminPanel(false)}
                  variant="ghost"
                  size="sm"
                  className="text-gray-400 hover:text-white"
                >
                  ✕
                </Button>
              </div>
              
              {!isAdminAuthenticated ? (
                  <div className="space-y-4">
                    <p className="text-sm text-muted-foreground">
                      Enter both username and password for admin access
                    </p>
                    <div className="space-y-3">
                      <div>
                        <Label htmlFor="admin-username" className="text-gray-300">Username</Label>
                        <Input
                          id="admin-username"
                          type="text"
                          value={adminUsername}
                          onChange={(e) => setAdminUsername(e.target.value)}
                          placeholder="Enter username"
                          className="bg-gray-800 border-gray-600 text-white mt-1"
                        />
                      </div>
                      <div>
                        <Label htmlFor="admin-password" className="text-gray-300">Password</Label>
                        <Input
                          id="admin-password"
                          type="text"
                          value={adminPassword}
                          onChange={(e) => setAdminPassword(e.target.value)}
                          placeholder="Enter password"
                          className="bg-gray-800 border-gray-600 text-white mt-1"
                          onKeyPress={(e) => e.key === 'Enter' && handleAdminLogin()}
                        />
                      </div>
                    </div>
                    <Button
                      onClick={handleAdminLogin}
                      className="w-full bg-red-600 hover:bg-red-700 text-white"
                      disabled={!adminUsername.trim() || !adminPassword.trim()}
                    >
                      <Key className="w-4 h-4 mr-2" />
                      Access
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="p-3 bg-green-500/10 border border-green-500/30 rounded">
                      <p className="text-green-400 font-semibold text-sm">✅ Admin Access Granted</p>
                    </div>
                    
                    <div className="space-y-3">
                      <Button
                        onClick={handleUploadCurrentBlockchain}
                        className="w-full bg-blue-600 hover:bg-blue-700 text-white"
                      >
                        <RefreshCw className="w-4 h-4 mr-2" />
                        Upload Current Blockchain
                      </Button>
                      
                      <div className="relative">
                        <input
                          type="file"
                          accept=".json,.blockchain"
                          onChange={handleUploadFromFile}
                          className="hidden"
                          id="admin-blockchain-upload"
                        />
                        <Button
                          onClick={() => document.getElementById('admin-blockchain-upload')?.click()}
                          className="w-full bg-orange-600 hover:bg-orange-700 text-white"
                        >
                          <Upload className="w-4 h-4 mr-2" />
                          Upload from File
                        </Button>
                      </div>
                      
                      <Button
                        onClick={() => {
                          setIsAdminAuthenticated(false);
                          setAdminUsername("");
                          setAdminPassword("");
                          setShowAdminPanel(false);
                        }}
                        variant="outline"
                        className="w-full border-red-500/30 text-red-400 hover:bg-red-500/10"
                      >
                        Logout
                      </Button>
                      
                      <Button
                        onClick={() => setShowUploadHistory(!showUploadHistory)}
                        variant="outline"
                        className="w-full border-purple-500/30 text-purple-400 hover:bg-purple-500/10"
                      >
                        <History className="w-4 h-4 mr-2" />
                        {showUploadHistory ? 'Hide Upload History' : 'Show Upload History'}
                      </Button>
                    </div>
                    
                    {/* Upload History Section */}
                    {showUploadHistory && (
                      <div className="mt-4">
                        <AdminUploadHistory 
                          onUploadSuccess={() => {
                            console.log('Upload successful');
                          }}
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Trust Indicators */}
          <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6 lg:gap-8 mt-12 sm:mt-16 animate-fade-in-up delay-500 px-4">
            <div className="flex items-center gap-2 text-muted-foreground">
              <Shield className="w-4 h-4 sm:w-5 sm:h-5 text-gold" />
              <span className="text-xs sm:text-sm">Non-Custodial</span>
            </div>
            <div className="flex items-center gap-2 text-muted-foreground">
              <Coins className="w-4 h-4 sm:w-5 sm:h-5 text-gold" />
              <span className="text-xs sm:text-sm">Metal-Backed</span>
            </div>
            <div className="flex items-center gap-2 text-muted-foreground">
              <Globe className="w-4 h-4 sm:w-5 sm:h-5 text-gold" />
              <span className="text-xs sm:text-sm">Decentralized</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Gradient Fade */}
      <div className="absolute bottom-0 left-0 right-0 h-32 bg-gradient-to-t from-background to-transparent" />
    </section>
  );
};

export default HeroSection;
