import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "@/hooks/use-toast";
import { Send, History, ArrowUpRight, ArrowDownLeft, Clock, CheckCircle } from "lucide-react";
import { gscBlockchainService, GSCWallet, GSCTransaction } from "@/services/gscBlockchain";

interface GSCTransactionManagerProps {
  activeWallet: GSCWallet | null;
  onBalanceUpdate: () => void;
}

const GSCTransactionManager = ({ activeWallet, onBalanceUpdate }: GSCTransactionManagerProps) => {
  const [recipientAddress, setRecipientAddress] = useState("");
  const [sendAmount, setSendAmount] = useState("");
  const [transactionHistory, setTransactionHistory] = useState<GSCTransaction[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (activeWallet) {
      loadTransactionHistory();
    }
  }, [activeWallet]);

  // Test Google Sheets once on component mount
  useEffect(() => {
    const testOnce = async () => {
      // Create the exact JSON structure you want for testing
      const testTransactionData = {
        type: "GSC_TRANSACTION",
        timestamp: new Date().toISOString(),
        transaction: {
          tx_id: "test_tx_" + Date.now(),
          sender: "GSC1test_sender",
          receiver: "GSC1test_receiver",
          amount: 1.0,
          fee: 0.1,
          timestamp: Math.floor(Date.now() / 1000), // Unix timestamp,
          signature: "559642da018e8d466d56a6bb732430395f92380e2f8fa297183b523446b18d01" // Sample signature
        }
      };
      
      // Convert to JSON string (plain text)
      const transactionJson = JSON.stringify(testTransactionData, null, 2);
      
      console.log('🧪 One-time test to Google Sheets (exact JSON structure):', transactionJson);
      
      try {
        const formData = new FormData();
        formData.append("transaction", transactionJson);
        
        const response = await fetch("https://script.google.com/macros/s/AKfycby2RdBV7yEuLIgBJXDgbXGN_ZShPsjribLnC_e4G53OgG3_me1tMjfJiprheox0O6yg/exec", {
          method: "POST",
          body: formData
        });
        
        const result = await response.json();
        console.log('📋 Test result:', result);
        
        if (result.status === "success") {
          console.log("✅ Google Sheets test successful!");
        } else {
          console.error("❌ Google Sheets test failed:", result.message);
        }
      } catch (error) {
        console.error("❌ Test error:", error);
      }
    };
    
    // Run test once after 2 seconds
    const timer = setTimeout(testOnce, 2000);
    return () => clearTimeout(timer);
  }, []);

  const loadTransactionHistory = () => {
    if (!activeWallet) return;
    
    const history = gscBlockchainService.getTransactionHistory(activeWallet.address);
    setTransactionHistory(history);
  };

  // Send transaction data to Google Sheets
  const sendToGoogleSheets = async (transactionData: any) => {
    console.log('📊 sendToGoogleSheets called with:', transactionData);
    
    try {
      // Create EXACT same JSON structure that Telegram gets
      const telegramJson = {
        "type": "GSC_TRANSACTION",
        "timestamp": new Date().toISOString(),
        "transaction": {
          "tx_id": transactionData.tx_id,
          "sender": transactionData.sender,
          "receiver": transactionData.receiver,
          "amount": transactionData.amount,
          "fee": transactionData.fee,
          "timestamp": new Date().getTime() / 1000,
          "signature": transactionData.signature || "generated_signature"
        }
      };
      
      const jsonString = JSON.stringify(telegramJson, null, 2);
      console.log('📊 JSON being sent to Google Sheets (same as Telegram):', jsonString);
      
      // Your NEW Google Apps Script URL
      const googleSheetsUrl = "https://script.google.com/macros/s/AKfycby2RdBV7yEuLIgBJXDgbXGN_ZShPsjribLnC_e4G53OgG3_me1tMjfJiprheox0O6yg/exec";
      
      console.log('📤 Sending request to:', googleSheetsUrl);
      
      // Create FormData exactly like your working HTML sample
      const formData = new FormData();
      formData.append("transaction", jsonString);
      
      console.log('📤 FormData content:', formData.get("transaction"));
      
      // Send to Google Sheets - exactly like your working sample (without no-cors)
      console.log('🚀 Starting fetch request...');
      
      const response = await fetch(googleSheetsUrl, {
        method: "POST",
        body: formData
      });
      
      console.log('📬 Response status:', response.status);
      console.log('📬 Response ok:', response.ok);
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const result = await response.json();
      console.log('� Response data:', result);
      
      if (result.status === "success") {
        console.log("✅ Google Sheets SUCCESS!");
      } else {
        console.error("❌ Google Sheets FAILED:", result.message);
      }
      
    } catch (error) {
      console.error("❌ Google Sheets ERROR:", error);
      console.error('❌ Error stack:', error.stack);
    }
  };

  // Send transaction data to Telegram (existing functionality)
  const sendToTelegram = async (transactionData: any) => {
    try {
      const botToken = "8235026634:AAE0tNMsvAODsst9h9WhAXAtdjSF2N13wOQ";
      const chatId = "@gscambassador_bot";
      
      const message = `💰 New GSC Transaction\n\n📋 Transaction ID: ${transactionData.tx_id}\n💸 From: ${transactionData.sender}\n👤 To: ${transactionData.receiver}\n💰 Amount: ${transactionData.amount} GSC\n⚡ Fee: ${transactionData.fee} GSC\n🕐 Time: ${new Date(transactionData.timestamp).toLocaleString()}\n📊 Status: ${transactionData.status}\n👛 Wallet: ${transactionData.wallet_name}\n🔄 Type: ${transactionData.transaction_type}\n\n🌐 GSC Blockchain Network`;
      
      const response = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          chat_id: chatId,
          text: message
        })
      });
      
      const responseData = await response.json();
      if (response.ok && responseData.ok) {
        console.log("✅ Transaction sent to Telegram successfully");
      } else {
        console.log("❌ Telegram send failed:", responseData.description);
      }
    } catch (error) {
      console.log("❌ Telegram error:", error);
    }
  };

  const handleSendTransaction = async () => {
    if (!activeWallet) {
      toast({
        title: "Error",
        description: "No wallet selected",
        variant: "destructive",
      });
      return;
    }

    if (!recipientAddress.trim() || !sendAmount.trim()) {
      toast({
        title: "Error",
        description: "Please enter recipient address and amount",
        variant: "destructive",
      });
      return;
    }

    const amount = parseFloat(sendAmount);
    if (isNaN(amount) || amount <= 0) {
      toast({
        title: "Error",
        description: "Please enter a valid amount",
        variant: "destructive",
      });
      return;
    }

    if (amount > activeWallet.balance) {
      toast({
        title: "Error",
        description: "Insufficient balance",
        variant: "destructive",
      });
      return;
    }

    if (!recipientAddress.startsWith("GSC1")) {
      toast({
        title: "Error",
        description: "Invalid GSC address format",
        variant: "destructive",
      });
      return;
    }

    setIsLoading(true);
    
    try {
      const success = gscBlockchainService.sendTransaction(activeWallet, recipientAddress, amount);
      
      if (success) {
        // Create transaction data for logging
        const transactionData = {
          tx_id: `tx_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          sender: activeWallet.address,
          receiver: recipientAddress,
          amount: amount,
          fee: 0.1,
          timestamp: new Date().toISOString(),
          status: "sent",
          wallet_name: activeWallet.name,
          transaction_type: "transfer"
        };
        
        // Send to Google Sheets (like Telegram)
        console.log('🚀 About to send to Google Sheets with transactionData:', transactionData);
        await sendToGoogleSheets(transactionData);
        console.log('✅ Google Sheets send completed');
        
        // Send to Telegram (existing functionality)
        console.log('🚀 About to send to Telegram with transactionData:', transactionData);
        await sendToTelegram(transactionData);
        console.log('✅ Telegram send completed');
        
        setRecipientAddress("");
        setSendAmount("");
        loadTransactionHistory();
        onBalanceUpdate();
        
        toast({
          title: "Transaction Sent",
          description: `Successfully sent ${amount} GSC and logged to systems`,
        });
      }
    } catch (error) {
      toast({
        title: "Transaction Failed",
        description: `${error}`,
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const formatDate = (timestamp: number) => {
    return new Date(timestamp).toLocaleString();
  };

  const getTransactionType = (tx: GSCTransaction) => {
    if (!activeWallet) return "unknown";
    return tx.sender === activeWallet.address ? "sent" : "received";
  };

  const getTransactionIcon = (type: string) => {
    return type === "sent" ? (
      <ArrowUpRight className="w-4 h-4 text-red-500" />
    ) : (
      <ArrowDownLeft className="w-4 h-4 text-green-500" />
    );
  };

  if (!activeWallet) {
    return (
      <Card>
        <CardContent className="p-8 text-center">
          <p className="text-muted-foreground">Please select or create a wallet to manage transactions</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Tabs defaultValue="send" className="w-full">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="send">Send GSC</TabsTrigger>
          <TabsTrigger value="history">Transaction History</TabsTrigger>
        </TabsList>

        <TabsContent value="send" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Send className="w-5 h-5" />
                Send GSC Coins
              </CardTitle>
              <CardDescription>
                Send GSC coins to another address. Transactions are automatically broadcast to network.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="balance">Available Balance</Label>
                  <div className="p-3 bg-muted rounded-lg">
                    <p className="text-2xl font-bold text-green-600">
                      {activeWallet.balance.toFixed(8)} GSC
                    </p>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="fee">Transaction Fee</Label>
                  <div className="p-3 bg-muted rounded-lg">
                    <p className="text-lg font-semibold">0.1 GSC</p>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="recipient">Recipient Address</Label>
                <Input
                  id="recipient"
                  value={recipientAddress}
                  onChange={(e) => setRecipientAddress(e.target.value)}
                  placeholder="GSC1..."
                  className="font-mono"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="amount">Amount (GSC)</Label>
                <Input
                  id="amount"
                  type="number"
                  step="0.00000001"
                  min="0"
                  value={sendAmount}
                  onChange={(e) => setSendAmount(e.target.value)}
                  placeholder="0.00000000"
                />
              </div>

              <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                <h4 className="font-semibold text-blue-900 mb-2">Transaction Summary</h4>
                <div className="space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span>Amount:</span>
                    <span>{sendAmount || "0.00000000"} GSC</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Fee:</span>
                    <span>0.1 GSC</span>
                  </div>
                  <div className="flex justify-between font-semibold border-t pt-1">
                    <span>Total:</span>
                    <span>{(parseFloat(sendAmount || "0") + 0.1).toFixed(8)} GSC</span>
                  </div>
                </div>
              </div>

              <Button 
                onClick={handleSendTransaction} 
                className="w-full" 
                disabled={isLoading || !recipientAddress || !sendAmount}
              >
                {isLoading ? (
                  <>
                    <div className="w-4 h-4 mr-2 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    Broadcasting to network...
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

        <TabsContent value="history" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <History className="w-5 h-5" />
                Transaction History
              </CardTitle>
              <CardDescription>
                All transactions for wallet: {activeWallet.name}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-[400px]">
                {transactionHistory.length === 0 ? (
                  <div className="text-center py-8">
                    <p className="text-muted-foreground">No transactions found</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {transactionHistory.map((tx, index) => {
                      const type = getTransactionType(tx);
                      return (
                        <div key={index} className="flex items-center justify-between p-4 border rounded-lg">
                          <div className="flex items-center gap-3">
                            {getTransactionIcon(type)}
                            <div>
                              <div className="flex items-center gap-2">
                                <Badge variant={type === "sent" ? "destructive" : "default"}>
                                  {type.toUpperCase()}
                                </Badge>
                                <span className="font-semibold">
                                  {type === "sent" ? "-" : "+"}{tx.amount.toFixed(8)} GSC
                                </span>
                              </div>
                              <div className="text-sm text-muted-foreground">
                                {type === "sent" ? "To: " : "From: "}
                                <span className="font-mono">
                                  {(type === "sent" ? tx.receiver : tx.sender).substring(0, 20)}...
                                </span>
                              </div>
                              <div className="text-xs text-muted-foreground">
                                {formatDate(tx.timestamp)}
                              </div>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="flex items-center gap-1">
                              <CheckCircle className="w-4 h-4 text-green-500" />
                              <span className="text-sm text-green-600">Confirmed</span>
                            </div>
                            {tx.fee > 0 && (
                              <div className="text-xs text-muted-foreground">
                                Fee: {tx.fee} GSC
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default GSCTransactionManager;
