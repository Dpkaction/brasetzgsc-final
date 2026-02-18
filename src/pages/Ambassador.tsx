import { useState } from "react";
import { Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { Globe, User, Mail, Phone, MapPin, Send, Loader2, Star, Users, Award, Link as LinkIcon, Wallet } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const Ambassador = () => {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    fullName: "",
    username: "",
    email: "",
    phone: "",
    country: "",
    city: "",
    walletAddress: "",
    socialMedia: "",
    socialMediaLink: "",
    reason: "",
  });

  const handleChange = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  // Function to discover the correct chat ID
  const discoverChatId = async (botToken: string): Promise<string | null> => {
    try {
      console.log("🔍 Discovering correct chat ID...");
      
      // Get bot updates to find recent interactions
      const updatesResponse = await fetch(`https://api.telegram.org/bot${botToken}/getUpdates`);
      const updatesData = await updatesResponse.json();
      
      if (updatesData.ok && updatesData.result && updatesData.result.length > 0) {
        // Get the most recent update
        const lastUpdate = updatesData.result[updatesData.result.length - 1];
        
        if (lastUpdate.message && lastUpdate.message.chat) {
          const chatId = lastUpdate.message.chat.id;
          console.log("✅ Found chat ID from recent message:", chatId);
          return chatId.toString();
        }
        
        if (lastUpdate.callback_query && lastUpdate.callback_query.message) {
          const chatId = lastUpdate.callback_query.message.chat.id;
          console.log("✅ Found chat ID from callback query:", chatId);
          return chatId.toString();
        }
      }
      
      console.log("❌ No recent messages found to discover chat ID");
      return null;
    } catch (error) {
      console.error("❌ Error discovering chat ID:", error);
      return null;
    }
  };

  // Test function to check chat ID discovery
  const testChatIdDiscovery = async () => {
    const botToken = "8235026634:AAE0tNMsvAODsst9h9WhAXAtdjSF2N13wOQ";
    console.log("🧪 Testing chat ID discovery...");
    
    const discoveredChatId = await discoverChatId(botToken);
    
    if (discoveredChatId) {
      console.log("🎉 SUCCESS! Discovered chat ID:", discoveredChatId);
      alert(`Chat ID discovered: ${discoveredChatId}\n\nThis ID will be used for sending applications.`);
    } else {
      console.log("❌ FAILED! No chat ID discovered.");
      alert("No chat ID found. Please send a message to @gscambassador_bot first.");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Validate required fields
    if (!formData.fullName || !formData.username || !formData.email || !formData.country || !formData.walletAddress) {
      toast({
        title: "Missing Fields",
        description: "Please fill all required fields",
        variant: "destructive",
      });
      return;
    }

    // Validate wallet address starts with GSC1
    if (formData.walletAddress && !formData.walletAddress.startsWith('GSC1')) {
      toast({
        title: "Invalid Wallet Address",
        description: "GSC wallet address must start with 'GSC1'",
        variant: "destructive",
      });
      return;
    }

    setIsSubmitting(true);

    try {
      // Google Apps Script URL from environment
      const GOOGLE_APPS_SCRIPT_URL = import.meta.env.VITE_GOOGLE_APPS_SCRIPT_URL || "https://script.google.com/macros/s/AKfycbwZVbbB8usFSYMdhfVT_gHLSzsXEmX69eee2EDQSD0WibenvcTpAGKaxanCTSf_wj1zkg/exec";
      
      // Prepare form data for Google Sheets
      const formDataForSheets = new URLSearchParams();
      formDataForSheets.append('fullName', formData.fullName);
      formDataForSheets.append('username', formData.username);
      formDataForSheets.append('email', formData.email);
      formDataForSheets.append('phone', formData.phone || '');
      formDataForSheets.append('country', formData.country);
      formDataForSheets.append('city', formData.city || '');
      formDataForSheets.append('walletAddress', formData.walletAddress || '');
      formDataForSheets.append('socialMedia', formData.socialMedia || '');
      formDataForSheets.append('socialMediaLink', formData.socialMediaLink || '');
      formDataForSheets.append('reason', formData.reason || '');

      // Submit to Google Sheets
      const response = await fetch(GOOGLE_APPS_SCRIPT_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: formDataForSheets.toString()
      });

      const result = await response.json();

      if (result.status === 'success') {
        // Also send to Telegram for immediate notification
        const botToken = "8235026634:AAE0tNMsvAODsst9h9WhAXAtdjSF2N13wOQ";
        const message = `🌟 New GSC Partner Application

👤 Full Name: ${formData.fullName}
🏷️ Username: ${formData.username}
📧 Email: ${formData.email}
📱 Phone: ${formData.phone || "Not provided"}
🌍 Country: ${formData.country}
🏙️ City: ${formData.city || "Not provided"}
� Wallet Address: ${formData.walletAddress}
� Social Media: ${formData.socialMedia || "Not provided"}
🔗 Social Media Link: ${formData.socialMediaLink || "Not provided"}

💭 Why do you want to be a GSC Partner?:
${formData.reason || "Not provided"}

📅 Submitted: ${new Date().toLocaleString()}
📋 Application ID: ${result.applicationId || 'N/A'}`;
        
        // Send to Telegram
        try {
          await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              chat_id: "@gscambassador_bot",
              text: message
            })
          });
        } catch (telegramError) {
          console.log("Telegram notification failed:", telegramError);
        }

        toast({
          title: "Application Submitted Successfully! 🎉",
          description: `Your application has been saved to our database. Application ID: ${result.applicationId || 'N/A'}`,
        });

        // Reset form
        setFormData({
          fullName: "",
          username: "",
          email: "",
          phone: "",
          country: "",
          city: "",
          walletAddress: "",
          socialMedia: "",
          socialMediaLink: "",
          reason: "",
        });
      } else {
        toast({
          title: "Submission Failed",
          description: result.message || "Failed to submit application. Please try again.",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error("Submission error:", error);
      toast({
        title: "Submission Failed",
        description: "Network error. Please check your connection and try again.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const benefits = [
    {
      icon: Award,
      title: "Mining Rewards",
      description: "Get lifetime transaction benefit and earn rewards after every new mining operation",
    },
    {
      icon: Award,
      title: "Lifetime Transaction Benefits",
      description: "Enjoy benefits on all transactions for a lifetime",
    },
    {
      icon: Star,
      title: "Exclusive Access",
      description: "Early access to new features and updates before public release",
    },
    {
      icon: Users,
      title: "Community Leadership",
      description: "Lead and grow the GSC community in your region",
    },
    {
      icon: Award,
      title: "Rewards Program",
      description: "Earn GSC bonuses for successful referrals and contributions",
    },
  ];

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      {/* Hero Section */}
      <section className="pt-32 pb-16 relative overflow-hidden">
        <div className="absolute inset-0 bg-hero-pattern" />
        <div className="absolute top-1/3 right-1/4 w-96 h-96 bg-gold/5 rounded-full blur-3xl" />

        <div className="container mx-auto px-4 lg:px-8 relative z-10">
          <div className="text-center max-w-3xl mx-auto">
            <span className="inline-block px-4 py-1 rounded-full bg-gold/10 text-gold text-sm font-medium mb-4 animate-fade-in-up">
              Join Our Network
            </span>
            <h1 className="font-display text-4xl md:text-5xl lg:text-6xl font-bold mb-6 animate-fade-in-up delay-100">
              Become a <span className="text-gradient-gold">GSC Partner</span>
            </h1>
            <p className="text-muted-foreground text-lg animate-fade-in-up delay-200">
              Help us build the future of sustainable digital finance. Represent GSC in your region 
              and be part of the revolution.
            </p>
          </div>
        </div>
      </section>

      {/* Benefits Section */}
      <section className="py-16 relative">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="grid md:grid-cols-3 gap-6 mb-16">
            {benefits.map((benefit, index) => (
              <div
                key={benefit.title}
                className="glass-card p-6 text-center animate-fade-in-up"
                style={{ animationDelay: `${index * 100}ms` }}
              >
                <div className="w-14 h-14 rounded-2xl bg-gold/10 flex items-center justify-center mx-auto mb-4">
                  <benefit.icon className="w-7 h-7 text-gold" />
                </div>
                <h3 className="font-display font-semibold text-lg mb-2">{benefit.title}</h3>
                <p className="text-sm text-muted-foreground">{benefit.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Application Form */}
      <section className="py-16 relative">
        <div className="absolute left-0 top-1/2 w-80 h-80 bg-gold/5 rounded-full blur-3xl" />

        <div className="container mx-auto px-4 lg:px-8 relative z-10">
          <div className="max-w-2xl mx-auto">
            <div className="text-center mb-10">
              <h2 className="font-display text-2xl md:text-3xl font-bold mb-3">
                Apply to be a <span className="text-gradient-gold">Partner</span>
              </h2>
              <p className="text-muted-foreground">
                Fill out the form below and we'll get back to you
              </p>
            </div>

            <form onSubmit={handleSubmit} className="glass-card p-8 md:p-10 space-y-6">
              <div className="grid md:grid-cols-2 gap-6">
                {/* Full Name */}
                <div className="space-y-2">
                  <Label htmlFor="fullName" className="flex items-center gap-2">
                    <User className="w-4 h-4 text-gold" />
                    Full Name *
                  </Label>
                  <Input
                    id="fullName"
                    placeholder="Your full name"
                    value={formData.fullName}
                    onChange={(e) => handleChange("fullName", e.target.value)}
                    className="bg-input border-border focus:border-gold"
                    required
                  />
                </div>

                {/* Username */}
                <div className="space-y-2">
                  <Label htmlFor="username" className="flex items-center gap-2">
                    <User className="w-4 h-4 text-gold" />
                    GSC Username *
                  </Label>
                  <Input
                    id="username"
                    placeholder="Your GSC username"
                    value={formData.username}
                    onChange={(e) => handleChange("username", e.target.value)}
                    className="bg-input border-border focus:border-gold"
                    required
                  />
                </div>

                {/* Email */}
                <div className="space-y-2">
                  <Label htmlFor="email" className="flex items-center gap-2">
                    <Mail className="w-4 h-4 text-gold" />
                    Email Address *
                  </Label>
                  <Input
                    id="email"
                    type="email"
                    placeholder="you@example.com"
                    value={formData.email}
                    onChange={(e) => handleChange("email", e.target.value)}
                    className="bg-input border-border focus:border-gold"
                    required
                  />
                </div>

                {/* Phone */}
                <div className="space-y-2">
                  <Label htmlFor="phone" className="flex items-center gap-2">
                    <Phone className="w-4 h-4 text-gold" />
                    Phone Number
                  </Label>
                  <Input
                    id="phone"
                    type="tel"
                    placeholder="+1 234 567 8900"
                    value={formData.phone}
                    onChange={(e) => handleChange("phone", e.target.value)}
                    className="bg-input border-border focus:border-gold"
                  />
                </div>

                {/* Country */}
                <div className="space-y-2">
                  <Label htmlFor="country" className="flex items-center gap-2">
                    <Globe className="w-4 h-4 text-gold" />
                    Country *
                  </Label>
                  <Input
                    id="country"
                    placeholder="Your country"
                    value={formData.country}
                    onChange={(e) => handleChange("country", e.target.value)}
                    className="bg-input border-border focus:border-gold"
                    required
                  />
                </div>

                {/* City */}
                <div className="space-y-2">
                  <Label htmlFor="city" className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-gold" />
                    City
                  </Label>
                  <Input
                    id="city"
                    placeholder="Your city"
                    value={formData.city}
                    onChange={(e) => handleChange("city", e.target.value)}
                    className="bg-input border-border focus:border-gold"
                  />
                </div>

                {/* GSC Wallet Address */}
                <div className="space-y-2">
                  <Label htmlFor="walletAddress" className="flex items-center gap-2">
                    <Wallet className="w-4 h-4 text-gold" />
                    GSC Wallet Address *
                  </Label>
                  <Input
                    id="walletAddress"
                    placeholder="GSC1..."
                    value={formData.walletAddress}
                    onChange={(e) => handleChange("walletAddress", e.target.value)}
                    className="bg-input border-border focus:border-gold font-mono text-sm"
                    required
                  />
                  <p className="text-xs text-muted-foreground">GSC wallet address must start with "GSC1" prefix</p>
                </div>

                {/* Social Media */}
                <div className="space-y-2">
                  <Label htmlFor="socialMedia" className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-gold" />
                    Social Media Platform
                  </Label>
                  <Select
                    value={formData.socialMedia}
                    onValueChange={(value) => handleChange("socialMedia", value)}
                  >
                    <SelectTrigger className="bg-input border-border focus:border-gold">
                      <SelectValue placeholder="Select your social media platform" />
                    </SelectTrigger>
                    <SelectContent className="bg-input border-border">
                      <SelectItem value="instagram">📷 Instagram</SelectItem>
                      <SelectItem value="linkedin">💼 LinkedIn</SelectItem>
                      <SelectItem value="youtube">🎥 YouTube</SelectItem>
                      <SelectItem value="twitter">🐦 Twitter/X</SelectItem>
                      <SelectItem value="facebook">📘 Facebook</SelectItem>
                      <SelectItem value="tiktok">🎵 TikTok</SelectItem>
                      <SelectItem value="other">🌐 Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Social Media Link */}
                <div className="space-y-2">
                  <Label htmlFor="socialMediaLink" className="flex items-center gap-2">
                    <LinkIcon className="w-4 h-4 text-gold" />
                    Social Media Profile Link
                  </Label>
                  <Input
                    id="socialMediaLink"
                    type="url"
                    placeholder="https://instagram.com/yourprofile"
                    value={formData.socialMediaLink}
                    onChange={(e) => handleChange("socialMediaLink", e.target.value)}
                    className="bg-input border-border focus:border-gold"
                  />
                </div>
              </div>

              {/* Motivation */}
              <div className="space-y-2">
                <Label htmlFor="motivation" className="flex items-center gap-2">
                  Why do you want to be a GSC Partner?
                </Label>
                <Textarea
                  id="reason"
                  placeholder="Tell us about yourself and why you're passionate about GSC..."
                  value={formData.reason}
                  onChange={(e) => handleChange("reason", e.target.value)}
                  className="bg-input border-border focus:border-gold min-h-[120px]"
                />
              </div>

              {/* Submit Button */}
              <Button
                type="submit"
                className="w-full btn-gold py-6 text-lg"
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                    Submitting...
                  </>
                ) : (
                  <>
                    <Send className="w-5 h-5 mr-2" />
                    Submit Application
                  </>
                )}
              </Button>
            </form>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
};

export default Ambassador;
