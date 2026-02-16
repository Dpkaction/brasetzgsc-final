import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Send } from "lucide-react";

const TransactionSubmit = () => {
  const [transaction, setTransaction] = useState("");
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"success" | "error" | "">("");

  const sendData = async () => {
    const msg = message;
    
    if (!transaction.trim()) {
      setMessage("Please enter a transaction value.");
      setMessageType("error");
      return;
    }

    try {
      const formData = new FormData();
      formData.append("transaction", transaction);

      console.log('📊 Sending transaction to Google Sheets:', transaction);

      const response = await fetch("https://script.google.com/macros/s/AKfycby2RdBV7yEuLIgBJXDgbXGN_ZShPsjribLnC_e4G53OgG3_me1tMjfJiprheox0O6yg/exec", {
        method: "POST",
        body: formData
      });

      console.log('📬 Response received:', response);

      const data = await response.json();
      console.log('📋 Response data:', data);

      if (data.status === "success") {
        setMessage("Transaction saved successfully!");
        setMessageType("success");
        setTransaction("");
        console.log("✅ Transaction saved to Google Sheets!");
      } else {
        setMessage(data.message);
        setMessageType("error");
        console.error("❌ Failed to save:", data.message);
      }
    } catch (error) {
      setMessage("Error connecting to server.");
      setMessageType("error");
      console.error("❌ Error:", error);
    }
  };

  const sendTransactionJSON = async () => {
    // Create the exact same formatted message that Telegram gets
    const transactionData = {
      tx_id: `tx_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      sender: "GSC1demo_sender",
      receiver: "GSC1demo_receiver",
      amount: 10.5,
      fee: 0.1,
      timestamp: new Date().toISOString(),
      status: "sent",
      wallet_name: "Demo_Wallet",
      transaction_type: "transfer"
    };

    // Create the exact same formatted message that Telegram gets
    const telegramMessage = `💰 New GSC Transaction\n\n📋 Transaction ID: ${transactionData.tx_id}\n💸 From: ${transactionData.sender}\n👤 To: ${transactionData.receiver}\n💰 Amount: ${transactionData.amount} GSC\n⚡ Fee: ${transactionData.fee} GSC\n🕐 Time: ${new Date(transactionData.timestamp).toLocaleString()}\n📊 Status: ${transactionData.status}\n👛 Wallet: ${transactionData.wallet_name}\n🔄 Type: ${transactionData.transaction_type}\n\n🌐 VAGS Blockchain Network`;
    
    console.log('🚀 Auto-submitting transaction message (same as Telegram):', telegramMessage);
    
    try {
      const formData = new FormData();
      formData.append("transaction", telegramMessage);

      const response = await fetch("https://script.google.com/macros/s/AKfycby2RdBV7yEuLIgBJXDgbXGN_ZShPsjribLnC_e4G53OgG3_me1tMjfJiprheox0O6yg/exec", {
        method: "POST",
        body: formData
      });

      const data = await response.json();
      console.log('📋 Auto-submit response:', data);

      if (data.status === "success") {
        setMessage("Transaction message saved successfully!");
        setMessageType("success");
        console.log("✅ Transaction message saved to Google Sheets!");
      } else {
        setMessage(data.message);
        setMessageType("error");
        console.error("❌ Auto-submit failed:", data.message);
      }
    } catch (error) {
      setMessage("Error connecting to server.");
      setMessageType("error");
      console.error("❌ Auto-submit error:", error);
    }
  };

  const getMessageClass = () => {
    if (messageType === "success") return "text-green-600";
    if (messageType === "error") return "text-red-600";
    return "";
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 to-blue-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <Card className="bg-white shadow-2xl">
          <CardHeader className="text-center pb-4">
            <CardTitle className="text-2xl font-bold text-gray-800">
              Transaction Submit
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Input
                type="text"
                value={transaction}
                onChange={(e) => setTransaction(e.target.value)}
                placeholder="Enter transaction value"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            
            <Button
              onClick={sendData}
              className="w-full bg-blue-800 hover:bg-blue-900 text-white font-medium py-3 rounded-lg transition-colors duration-300"
            >
              <Send className="w-4 h-4 mr-2" />
              Submit Transaction Message
            </Button>

            <div className="border-t pt-4">
              <Button
                onClick={sendTransactionJSON}
                variant="outline"
                className="w-full border-green-500 text-green-600 hover:bg-green-500 hover:text-white font-medium py-3 rounded-lg transition-colors duration-300"
              >
                🚀 Send Sample Transaction Message
              </Button>
            </div>

            {message && (
              <div className={`text-sm ${getMessageClass()} text-center p-2 rounded`}>
                {message}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default TransactionSubmit;
