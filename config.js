// ABCO Glazing website settings. No password goes in this file:
// each person types the password once in their browser.
window.ABCO_CONFIG = {
  // Paste the Web App URL from Apps Script (Deploy → Manage deployments). It ends in /exec
  API_URL: 'https://script.google.com/macros/s/AKfycbwvK1tdrVwLeHVL-IOq9af_-b9Zz3PAbPHOTNCKv-efJe0LrRoWaPDrrJo_0y8Uk6Ud/exec',

  // High Priority = bid due within this many days, OR sent by one of these people
  // (Project Source or Received Via), OR the High Priority box is ticked.
  HIGH_PRIORITY_DAYS: 3,
  HIGH_PRIORITY_SENDERS: ['Joe', 'Eli', 'Efraim'],

  // Due This Week tile = bid due within this many days
  DUE_THIS_WEEK_DAYS: 7,

  // Vendor filter list (any other vendor typed on a deal is added automatically)
  VENDORS: ['Gamco', 'Kawneer', 'Old Castle', 'Opulux', 'GEI', 'WHTB', 'Penn Sheet and Metals', 'SAFTI'],
  // Other spellings people use, so the filter still finds them (also searched in Remarks)
  VENDOR_ALIASES: { 'Old Castle': ['oldcastle'], 'Opulux': ['opalux'], 'Penn Sheet and Metals': ['penn sheet'] },

  PM_PRIORITIES: ['Urgent', 'High', 'Medium', 'Normal', 'Low'],
  REMINDER_PRIORITIES: ['High', 'Normal', 'Low'],
  REPEAT_OPTIONS: ['None', 'Daily', 'Weekly', 'Monthly'],

  // Largest file the Upload button accepts (Apps Script limit is about 50 MB)
  MAX_UPLOAD_MB: 20,
};
