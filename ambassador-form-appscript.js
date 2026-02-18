// Google Apps Script for GSC Ambassador Form
// This script handles form submissions and saves them to Google Sheets

// Configuration - Update these values after deploying
const CONFIG = {
  // Sheet name where data will be stored
  SHEET_NAME: "partner",
  
  // Email notifications (optional)
  NOTIFICATION_EMAIL: "your-email@example.com",
  
  // Column headers (must match the order in your Google Sheet)
  HEADERS: [
    "Timestamp",
    "Full Name",
    "GSC Username", 
    "Email Address",
    "Phone Number",
    "Country",
    "City",
    "GSC Wallet Address",
    "Social Media Platform",
    "Social Media Profile Link",
    "Why do you want to be a GSC Partner?",
    "IP Address",
    "User Agent"
  ]
};

// Initialize the sheet when script is first run
function initializeSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  
  // Create the sheet if it doesn't exist
  if (!ss.getSheetByName(CONFIG.SHEET_NAME)) {
    const sheet = ss.insertSheet(CONFIG.SHEET_NAME);
    sheet.getRange("A1:" + String.fromCharCode(65 + CONFIG.HEADERS.length - 1) + "1")
          .setValues([CONFIG.HEADERS])
          .setFontWeight("bold")
          .setBackground("#4285F4")
          .setFontColor("white");
    
    // Auto-resize columns using correct method
    for (let i = 1; i <= CONFIG.HEADERS.length; i++) {
      sheet.autoResizeColumn(i);
    }
    
    // Freeze the header row
    sheet.setFrozenRows(1);
    
    // Add conditional formatting for better readability
    sheet.getRange("A2:M").setFontFamily("Arial").setFontSize(10);
  }
  
  return ss.getSheetByName(CONFIG.SHEET_NAME);
}

// Main function to handle form submissions
function doPost(e) {
  try {
    // Log the incoming data for debugging
    Logger.log("Form submission received: " + JSON.stringify(e));
    
    // Parse the form data
    const formData = e.parameter;
    
    // Validate required fields (Full Name, GSC Username, Email, Country, GSC Wallet Address)
    const requiredFields = ['fullName', 'username', 'email', 'country', 'walletAddress'];
    for (const field of requiredFields) {
      if (!formData[field] || formData[field].trim() === '') {
        return ContentService.createTextOutput(JSON.stringify({
          status: 'error',
          message: `Missing required field: ${field}`
        })).setMimeType(ContentService.MimeType.JSON);
      }
    }
    
    // Get or create the sheet
    const sheet = initializeSheet();
    
    // Prepare the row data in the correct order
    const rowData = [
      new Date().toISOString(), // Timestamp
      formData.fullName || '', // Full Name
      formData.username || '', // GSC Username
      formData.email || '', // Email Address
      formData.phone || '', // Phone Number
      formData.country || '', // Country
      formData.city || '', // City
      formData.walletAddress || '', // GSC Wallet Address
      formData.socialMedia || '', // Social Media Platform
      formData.socialMediaLink || '', // Social Media Profile Link
      formData.reason || '', // Why do you want to be a GSC Partner?
      e.parameters.ip || 'Unknown', // IP Address
      e.parameters.userAgent || 'Unknown' // User Agent
    ];
    
    // Append the new row
    sheet.appendRow(rowData);
    
    // Get the row number for confirmation
    const lastRow = sheet.getLastRow();
    
    // Send email notification (if configured)
    if (CONFIG.NOTIFICATION_EMAIL && CONFIG.NOTIFICATION_EMAIL !== "your-email@example.com") {
      sendEmailNotification(formData, lastRow);
    }
    
    // Return success response
    return ContentService.createTextOutput(JSON.stringify({
      status: 'success',
      message: 'Application submitted successfully',
      rowNumber: lastRow,
      applicationId: `GSC-${Date.now()}`
    })).setMimeType(ContentService.MimeType.JSON);
    
  } catch (error) {
    Logger.log("Error processing form submission: " + error.toString());
    
    return ContentService.createTextOutput(JSON.stringify({
      status: 'error',
      message: 'Server error: ' + error.toString()
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

// Send email notification about new application
function sendEmailNotification(formData, rowNumber) {
  try {
    const subject = "🌟 New GSC Ambassador Application - " + formData.fullName;
    
    const body = `
A new GSC Ambassador application has been submitted:

📋 Application Details:
• Row Number: ${rowNumber}
• Full Name: ${formData.fullName}
• GSC Username: ${formData.username}
• Email: ${formData.email}
• Phone: ${formData.phone || 'Not provided'}
• Country: ${formData.country}
• City: ${formData.city || 'Not provided'}
• GSC Wallet Address: ${formData.walletAddress}
• Social Media: ${formData.socialMedia || 'Not provided'}
• Social Link: ${formData.socialMediaLink || 'Not provided'}

💭 Why do you want to be a GSC Partner?:
${formData.reason || 'Not provided'}

📅 Submitted: ${new Date().toLocaleString()}

🔗 View Applications: ${SpreadsheetApp.getActiveSpreadsheet().getUrl()}

Please review this application at your earliest convenience.
    `;
    
    MailApp.sendEmail({
      to: CONFIG.NOTIFICATION_EMAIL,
      subject: subject,
      body: body,
      htmlBody: body.replace(/\n/g, '<br>')
    });
    
  } catch (error) {
    Logger.log("Error sending email notification: " + error.toString());
  }
}

// Function to get all applications (for admin dashboard)
function getApplications() {
  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.SHEET_NAME);
    if (!sheet) {
      return ContentService.createTextOutput(JSON.stringify({
        status: 'error',
        message: 'Sheet not found'
      })).setMimeType(ContentService.MimeType.JSON);
    }
    
    const data = sheet.getDataRange().getValues();
    const headers = data[0];
    const rows = data.slice(1);
    
    const applications = rows.map((row, index) => {
      const app = {};
      headers.forEach((header, i) => {
        app[header.toLowerCase().replace(/\s+/g, '_')] = row[i];
      });
      app.row_number = index + 2; // +2 because of header row and 0-based index
      return app;
    });
    
    return ContentService.createTextOutput(JSON.stringify({
      status: 'success',
      data: applications,
      total: applications.length
    })).setMimeType(ContentService.MimeType.JSON);
    
  } catch (error) {
    return ContentService.createTextOutput(JSON.stringify({
      status: 'error',
      message: error.toString()
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

// Function to get statistics
function getStatistics() {
  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.SHEET_NAME);
    if (!sheet) {
      return ContentService.createTextOutput(JSON.stringify({
        status: 'error',
        message: 'Sheet not found'
      })).setMimeType(ContentService.MimeType.JSON);
    }
    
    const data = sheet.getDataRange().getValues();
    const rows = data.slice(1); // Skip header
    
    const stats = {
      total_applications: rows.length,
      applications_today: 0,
      applications_this_week: 0,
      applications_this_month: 0,
      country_breakdown: {},
      social_media_breakdown: {}
    };
    
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    
    rows.forEach(row => {
      const timestamp = new Date(row[0]);
      
      if (timestamp >= today) stats.applications_today++;
      if (timestamp >= weekAgo) stats.applications_this_week++;
      if (timestamp >= monthAgo) stats.applications_this_month++;
      
      // Country breakdown
      const country = row[5] || 'Unknown';
      stats.country_breakdown[country] = (stats.country_breakdown[country] || 0) + 1;
      
      // Social media breakdown
      const socialMedia = row[7] || 'Unknown';
      stats.social_media_breakdown[socialMedia] = (stats.social_media_breakdown[socialMedia] || 0) + 1;
    });
    
    return ContentService.createTextOutput(JSON.stringify({
      status: 'success',
      data: stats
    })).setMimeType(ContentService.MimeType.JSON);
    
  } catch (error) {
    return ContentService.createTextOutput(JSON.stringify(MimeType.JSON));
  }
}

// Function to setup the spreadsheet
function setup() {
  const sheet = initializeSheet();
  
  // Add data validation for email column
  const emailRule = SpreadsheetApp.newDataValidation()
    .requireTextIsEmail()
    .setAllowInvalid(false)
    .setError('Please enter a valid email address')
    .setHelpText('example@domain.com')
    .build();
    
  sheet.getRange('D2:D').setDataValidation(emailRule);
  
  // Add protection to header row
  const protection = sheet.getRange('A1:L1').protect();
  protection.setDescription('Header row protection');
  protection.removeEditors(protection.getEditors());
  protection.addEditor(SpreadsheetApp.getActiveSpreadsheet().getOwner());
  
  SpreadsheetApp.getUi().alert('GSC Ambassador Form setup complete! The sheet is ready to receive applications.');
}

// Create custom menu
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('GSC Ambassador Form')
    .addItem('Setup Sheet', 'setup')
    .addItem('View Statistics', 'showStatistics')
    .addItem('Get Web App URL', 'getWebAppUrl')
    .addToUi();
}

// Function to show statistics in a dialog
function showStatistics() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.SHEET_NAME);
  if (!sheet) {
    SpreadsheetApp.getUi().alert('Please run "Setup Sheet" first.');
    return;
  }
  
  const data = sheet.getDataRange().getValues();
  const totalApps = data.length - 1; // Subtract header row
  
  const htmlOutput = HtmlService.createHtmlOutput(`
    <div style="padding: 20px; font-family: Arial, sans-serif;">
      <h2>📊 GSC Ambassador Form Statistics</h2>
      <p><strong>Total Applications:</strong> ${totalApps}</p>
      <p><strong>Sheet Name:</strong> ${CONFIG.SHEET_NAME}</p>
      <p><strong>Last Updated:</strong> ${new Date().toLocaleString()}</p>
      <br>
      <button onclick="google.script.host.close()" style="padding: 10px 20px; background: #4285F4; color: white; border: none; border-radius: 4px; cursor: pointer;">Close</button>
    </div>
  `).setWidth(400).setHeight(200);
  
  SpreadsheetApp.getUi().showModalDialog(htmlOutput, 'Statistics');
}

// Function to get the Web App URL
function getWebAppUrl() {
  const url = ScriptApp.getService().getUrl();
  SpreadsheetApp.getUi().alert('Web App URL: ' + url);
}
