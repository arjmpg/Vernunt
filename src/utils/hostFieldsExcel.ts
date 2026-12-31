import * as XLSX from 'xlsx';
import {
  HOST_AGREEMENT_EFFECTIVE_DATE,
  HOST_AGREEMENT_VERSION,
  HOST_PLATFORM_FEE_GST_PERCENT,
  HOST_PLATFORM_FEE_PERCENT,
} from '../data/hostAgreement.ts';

export const HOST_FIELDS_EXCEL_FILENAME = 'Vernunt_Host_Onboarding_And_Listing_Fields.xlsx';

export function buildHostFieldsWorkbook(): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();

  // ==================== SHEET 1: HOST SIGN-UP & KYC ====================
  const signupHeaders = [
    '#',
    'Section',
    'Field Name',
    'Mandatory?',
    'Data Type / Format',
    'Allowed Values / Options',
    'Example Entry',
    'Where Collected',
    'Verification / Legal Purpose',
  ];

  const signupRows: Array<Array<string | number>> = [
    [1, 'Account & Contact', 'Representative / Host Full Name', 'YES', 'Text', 'Full legal name (as per Govt ID)', 'Ananya Rao', 'All Host Sign-Ups', 'Identifies authorized signatory under Indian Contract Act, 1872'],
    [2, 'Account & Contact', 'Organization / Studio / Academy Name', 'YES', 'Text', 'Registered or trading name', 'SparkKids Art & Robotics Studio', 'All Host Sign-Ups', 'Public host name on Event/Class listings & Agreement Party B'],
    [3, 'Account & Contact', 'Entity Type', 'YES', 'Dropdown', 'Individual | Company (incl. LLP/Firm/Trust)', 'Company', 'HostAuthGate / RegistrationHub', 'Determines KYC docs & TDS threshold (Individuals ≤ ₹5L vs ₹0 for Companies/LLPs)'],
    [4, 'Account & Contact', 'Primary Hosting Category', 'YES', 'Dropdown', 'Kids Workshops & Art/Craft | Sports, Football & Swimming | Music, Dance & Performing Arts | STEM, Coding & Robotics | Weekend Kids Events & Summer Camps | Chess, Skating & Martial Arts | Storytelling, Drama & Book Clubs | Parent-Child Meetups', 'STEM, Coding & Robotics Academy', 'All Host Sign-Ups', 'Marketplace categorization & search filtering'],
    [5, 'Account & Contact', 'Additional Specialties / Sub-Categories', 'Optional', 'Multi-Select', 'Multiple categories or custom "Others"', 'Art, Craft, Robotics', 'RegistrationHub', 'Helps parents discover relevant classes/activities'],
    [6, 'Verification', 'Mobile Number (+91)', 'YES', '10-digit Number', 'Indian mobile number + SMS OTP verification', '9876543210', 'All Host Sign-Ups', 'Mandatory OTP verification & SMS fee-revision notices'],
    [7, 'Verification', 'Email ID', 'YES', 'Email', 'Valid active email + Email OTP verification', 'hello@sparkkids.in', 'All Host Sign-Ups', 'Mandatory for Host Agreement PDF copy, Admin approval & fee-revision notices'],
    [8, 'Address', 'Street Address / Building / Area', 'YES', 'Text', 'Complete physical/operating street address', '14, 7th Main, Indiranagar', 'All Host Sign-Ups', 'Venue/business verification & jurisdiction records'],
    [9, 'Address', 'City', 'YES', 'Text', 'City name', 'Bengaluru', 'All Host Sign-Ups', 'Location discovery & intra-state GST determination'],
    [10, 'Address', 'State', 'YES', 'Text', 'Indian State / UT', 'Karnataka', 'All Host Sign-Ups', 'CGST+SGST (Karnataka) vs IGST (inter-state) determination'],
    [11, 'Address', 'PIN Code', 'YES', '6-digit Number', 'Valid Indian postal PIN code', '560038', 'All Host Sign-Ups', 'Radius-based parent discovery'],
    [12, 'Profile', 'Experience (Years)', 'Optional', 'Number', 'Years of teaching/hosting experience (0–60)', '6', 'HostAuthGate', 'Parent trust signal & Admin KYC review'],
    [13, 'Profile', 'Host Bio / About You', 'YES (on /host)', 'Long Text', 'Short summary of classes/events, safety & style', 'Certified Montessori & robotics educators with 6+ years running weekend kids camps.', 'HostAuthGate / RegistrationHub', 'Displayed on Host profile & reviewed by Admin'],
    [14, 'Profile', 'Profile Photo / Brand Logo', 'Optional (Recommended)', 'Image (JPG/PNG)', 'Square photo/logo ≤ 5 MB', 'studio-logo.png', 'RegistrationHub', 'Improves trust & ticket card appearance'],
    [15, 'Business & Tax', 'Registration / CIN / LLPIN / GSTIN / PAN', 'Optional in UI (Recommended)', 'Alphanumeric', 'PAN (10 chars) / GSTIN (15 chars) / CIN / LLPIN', '29ABCDE1234F1Z5', 'All Host Sign-Ups', 'PAN mandatory for payouts to avoid 5% TDS penalty (§ 206AA)'],
    [16, 'Business & Tax', 'Company Website', 'Optional', 'URL', 'https://...', 'https://sparkkids.in', 'RegistrationHub (Company)', 'Brand legitimacy verification'],
    [17, 'Business & Tax', 'Representative Designation', 'Optional', 'Text', 'Director / Founder / Partner / Owner', 'Founder & Director', 'RegistrationHub (Company)', 'Confirms signing authority under Indian Contract Act'],
    [18, 'KYC Uploads', 'Authorized Signatory Govt ID Proof', 'YES (Recommended on /host)', 'PDF / Image ≤ 5 MB', 'Aadhaar / Passport / Driving License / Voter ID', 'aadhaar_ananya.pdf', 'All Host Sign-Ups', 'Identity & child-safety KYC audit before Admin approval'],
    [19, 'KYC Uploads', 'Company Registration / GST Certificate', 'YES (if Company)', 'PDF / Image ≤ 5 MB', 'Certificate of Incorporation / LLP Deed / GST Reg', 'gst_cert.pdf', 'RegistrationHub / PortalAuthModal', 'Business entity existence verification'],
    [20, 'KYC Uploads', 'Operating Address Proof', 'YES (if Company)', 'PDF / Image ≤ 5 MB', 'Electricity Bill / Rent Agreement / Property Tax', 'address_proof.pdf', 'RegistrationHub (Company)', 'Confirms physical operating premises'],
    [21, 'Legal Agreement', 'Host Master Agreement Acceptance', 'YES (Mandatory)', 'Checkbox + Modal View', 'Checked after viewing 18 Articles & 19 Indian Acts', 'Accepted (2026-v3.1)', 'All Host Sign-Ups', 'Binding IT Act § 10A execution — Flat 10% + 18% GST fee, revision via Email/SMS'],
    [22, 'System Auto-Recorded', 'Agreement ID, Timestamp, Hash & PDF Email', 'Auto-Generated', 'System Audit Fields', 'Unique ID + IST timestamp + hash + PDF attached', 'VRN-HOST-AGR-2026-482910', 'Backend / Email Logs', 'Legal proof copy emailed automatically to Host sign-up email ID'],
  ];

  const wsSignup = XLSX.utils.aoa_to_sheet([signupHeaders, ...signupRows]);
  wsSignup['!cols'] = [
    { wch: 4 }, { wch: 20 }, { wch: 36 }, { wch: 22 }, { wch: 18 },
    { wch: 42 }, { wch: 28 }, { wch: 26 }, { wch: 44 },
  ];
  XLSX.utils.book_append_sheet(wb, wsSignup, '1. Host Sign-Up & KYC');

  // ==================== SHEET 2: TAX, BANK & SAFETY (PAYOUT READINESS) ====================
  const taxBankHeaders = [
    '#',
    'Category',
    'Field Name',
    'Mandatory for Payouts / Safety?',
    'Format / Validation',
    'Example Entry',
    'Why Needed / Applicable Act & Penalty',
  ];

  const taxBankRows: Array<Array<string | number>> = [
    [1, 'Tax Compliance', 'PAN Number (Individual / Entity)', 'YES — Mandatory', '10 chars (e.g. ABCDE1234F)', 'ABCDE1234F', 'Income-tax Act § 194-O / Income-tax Act 2025 § 393(1): Without valid/active PAN, Vernunt MUST deduct 5% penal TDS under § 206AA instead of 0.1%!'],
    [2, 'Tax Compliance', 'Aadhaar Number (Linked with PAN)', 'YES (for Individuals)', '12 digits (masked on UI)', 'XXXX XXXX 4321', 'Confirms active/operative PAN status to avoid 5% penal TDS rate'],
    [3, 'Tax Compliance', 'GST Registered? (Yes / No)', 'YES', 'Yes | No', 'No', 'Determines if Vernunt must collect 0.5% GST TCS under CGST Act § 52'],
    [4, 'Tax Compliance', 'GSTIN Number', 'YES if turnover ≥ ₹20L', '15 alphanumeric chars', '29ABCDE1234F1Z5', 'Mandatory if annual all-India turnover crosses ₹20L (₹10L special-category states) — Notif. 65/2017'],
    [5, 'Tax Compliance', 'Annual Aggregate Turnover Slab', 'YES', '< ₹20 Lakh | ₹20L–₹1 Cr | > ₹1 Cr', '< ₹20 Lakh', 'Verifies Notif. 65/2017 unregistered service-provider exemption'],
    [6, 'Tax Compliance', 'Annual Vernunt Sales Estimate (Individuals)', 'YES (Individuals/HUFs)', '≤ ₹5 Lakh | > ₹5 Lakh', '≤ ₹5 Lakh', 'Resident Individuals/HUFs with PAN are TDS-exempt only up to ₹5L/FY on Vernunt'],
    [7, 'Bank Payout', 'Account Holder Name', 'YES', 'Exact name matching bank & PAN', 'SparkKids Art & Robotics Studio', 'RBI / PMLA payout verification'],
    [8, 'Bank Payout', 'Bank Name', 'YES', 'Bank name', 'HDFC Bank', 'NEFT / IMPS / RTGS settlement'],
    [9, 'Bank Payout', 'Bank Account Number', 'YES', 'Numeric account number', '50200012345678', 'Direct settlement of Net Host Payouts (T+3 to T+7 days)'],
    [10, 'Bank Payout', 'IFSC Code', 'YES', '11 chars (e.g. HDFC0001234)', 'HDFC0001234', 'Bank branch routing code'],
    [11, 'Bank Payout', 'UPI ID (Optional)', 'Optional', 'name@bank', 'sparkkids@hdfcbank', 'Alternate instant payout reference (optional)'],
    [12, 'Bank Payout', 'Cancelled Cheque / Passbook Front Page', 'YES (before 1st payout)', 'PDF / Image ≤ 5 MB', 'cancelled_cheque.jpg', 'Verifies bank account ownership & prevents payout fraud'],
    [13, 'Child Safety', 'Police Background Clearance Certificate', 'YES (drop-off kids programs)', 'PDF / Image', 'police_verification.pdf', 'POCSO Act, 2012 & Juvenile Justice Act, 2015 staff vetting compliance'],
    [14, 'Child Safety', 'Lead Instructor Qualification / Cert', 'Optional (Recommended)', 'PDF / Image', 'coach_cert.pdf', 'Verifies claimed qualifications for sports, swimming, yoga, music, etc.'],
    [15, 'Food & Venue', 'FSSAI Registration / License Number', 'YES if serving food/snacks', '14-digit FSSAI number', '21224001001234', 'Food Safety and Standards Act, 2006 (mandatory if food/beverages provided)'],
    [16, 'Food & Venue', 'Public Liability Insurance Policy No.', 'Optional (Recommended)', 'Policy number / PDF', 'PLI-2026-99812', 'Recommended protection under Public Liability Insurance Act, 1991'],
    [17, 'Venue Safety', 'Venue Fire / Safety Self-Declaration', 'YES (Physical events)', 'Yes / No', 'Yes', 'Confirms clear exits, extinguishers & pediatric first-aid kit on site'],
  ];

  const wsTax = XLSX.utils.aoa_to_sheet([taxBankHeaders, ...taxBankRows]);
  wsTax['!cols'] = [
    { wch: 4 }, { wch: 18 }, { wch: 36 }, { wch: 26 }, { wch: 28 }, { wch: 26 }, { wch: 56 },
  ];
  XLSX.utils.book_append_sheet(wb, wsTax, '2. Recommended Tax & Bank');

  // ==================== SHEET 3: EVENT, CLASS & ACTIVITY LISTING FIELDS ====================
  const listingHeaders = [
    '#',
    'Section / Type',
    'Field Name',
    'Mandatory?',
    'Data Type / Format',
    'Allowed Values / Options',
    'Example Entry',
    'Notes',
  ];

  const listingRows: Array<Array<string | number>> = [
    [1, 'Classification', 'Listing Type', 'YES', 'Radio / Enum', 'event | classes | activity', 'classes', 'Controls which dynamic fields appear below'],
    [2, 'Classification', 'Delivery Mode', 'YES', 'Radio / Enum', 'physical | virtual', 'physical', 'Determines venue address vs online meeting fields'],
    [3, 'Basic Info', 'Event / Class / Activity Title', 'YES', 'Text', 'Clear descriptive title', 'Weekend Robotics & Coding Camp for Kids', 'Shown in cards, SEO URL & QR tickets'],
    [4, 'Basic Info', 'Description', 'YES', 'Long Text', 'Full details, safety info, exclusions', 'Hands-on LEGO & Arduino robotics camp with 1:8 coach ratio.', 'Truthful description mandated by Consumer Protection Act'],
    [5, 'Basic Info', 'Category', 'YES', 'Dropdown', 'Event | Workshop | Sports | Music | Dance | Art | STEM | Camp | etc.', 'STEM', 'Marketplace filter category'],
    [6, 'Schedule', 'Start Date', 'YES', 'Date (YYYY-MM-DD)', 'Valid future/current date', '2026-11-14', 'First day of event/class'],
    [7, 'Schedule', 'End Date', 'YES', 'Date (YYYY-MM-DD)', 'On or after Start Date', '2026-11-15', 'Last day of event/class'],
    [8, 'Schedule', 'Session Time', 'YES', 'Text', 'e.g. 10:00 AM – 12:30 PM', '10:00 AM – 12:30 PM', 'Displayed on ticket & reminders'],
    [9, 'Schedule', 'Is Recurring?', 'Optional', 'Boolean', 'Yes | No', 'Yes', 'Enable for repeating batches/sessions'],
    [10, 'Schedule', 'Recurring Slots', 'If Recurring = Yes', 'List of Text', 'Comma-separated slots', 'Sat 10:00 AM, Sun 10:00 AM', 'Selectable time slots during booking'],
    [11, 'Physical Venue', 'Venue Address / Location', 'YES (if physical)', 'Text', 'Full venue address', 'SparkKids Studio, Indiranagar, Bengaluru', 'Required for parent navigation'],
    [12, 'Physical Venue', 'Venue Details / Landmark', 'Optional', 'Text', 'Floor, room, parking info', '2nd Floor, above Axis Bank, parking available', 'Helps smooth arrival'],
    [13, 'Physical Venue', 'Google Maps URL', 'Optional', 'URL', 'https://maps.google.com/...', 'https://maps.google.com/?q=12.9716,77.6412', 'One-tap directions for parents'],
    [14, 'Virtual Online', 'Virtual Platform', 'YES (if virtual)', 'Dropdown', 'Google Meet | Zoom | Google Chat | Other', 'Google Meet', 'Meeting software used'],
    [15, 'Virtual Online', 'Meeting Link', 'YES (if virtual)', 'URL', 'Valid meeting URL', 'https://meet.google.com/abc-defg-hij', 'Shared only with confirmed ticket holders'],
    [16, 'Virtual Online', 'Virtual Meeting Instructions', 'Optional', 'Text', 'Passcode / browser / prep note', 'Join 5 mins early with laptop & webcam.', 'Printed on confirmation pass'],
    [17, 'Classes Only', 'Subject / Skill Taught', 'Optional', 'Text', 'Skill name', 'Robotics & Block Coding', 'Shown on Class listings'],
    [18, 'Classes Only', 'Batch Schedule', 'Optional', 'Text', 'Days & cadence', 'Every Saturday & Sunday (4 Weeks)', 'Shown on Class listings'],
    [19, 'Classes Only', 'Maximum Batch Size', 'Optional', 'Number', 'Positive integer (respect 1:10 ratio)', '15', 'Helps enforce child supervision ratios'],
    [20, 'Classes Only', 'Prerequisites', 'Optional', 'Text', 'Prior skills needed', 'No prior coding needed; bring tablet/laptop.', 'Sets parent expectations'],
    [21, 'Activity Only', 'Activity Theme', 'Optional', 'Text', 'Theme title', 'Eco-Friendly Terrarium Making', 'Shown on Activity listings'],
    [22, 'Activity Only', 'Supplies Provided', 'Optional', 'Text', 'Included materials', 'Glass jar, pebbles, soil, succulents, apron', 'Must be provided as advertised'],
    [23, 'Activity Only', 'Things to Bring', 'Optional', 'Text', 'Items attendee brings', 'Water bottle & carry bag', 'Parent checklist'],
    [24, 'Event Only', 'Event Genre', 'Optional', 'Text', 'Type of event', 'Family Science Carnival', 'Shown on Event listings'],
    [25, 'Event Only', 'Chief Guest / Performer', 'Optional', 'Text', 'Name if applicable', 'Dr. Karthik Menon', 'Optional highlight'],
    [26, 'Event Only', 'Dress Code', 'Optional', 'Text', 'Clothing guidance', 'Comfortable sportswear & closed shoes', 'Optional guidance'],
    [27, 'Event Only', 'Refreshments Included', 'Optional', 'Text', 'Food/allergen disclosure', 'Healthy juice & fruit box (Nut-free)', 'Must follow FSSAI if serving food'],
    [28, 'Media & Meta', 'Cover Photo / Banner URL', 'YES (Recommended)', 'Image (JPG/PNG)', 'High-res 16:9 image', 'robotics-banner.jpg', 'Shown on listing card & social share'],
    [29, 'Media & Meta', 'Target Age Range', 'YES (Recommended)', 'Text', 'e.g. 5–10 Years', '6–12 Years', 'Helps parents match child age'],
    [30, 'Media & Meta', 'Search Tags', 'Optional', 'Comma-separated Text', 'Keywords', 'robotics, coding, kids, weekend, bengaluru', 'Improves discovery & SEO'],
    [31, 'Ticket Tier (Repeat per tier)', 'Tier Name', 'YES', 'Text', 'Pass label', 'Standard Admission (1 Child + 1 Parent)', 'Supports multiple tiers per listing'],
    [32, 'Ticket Tier (Repeat per tier)', 'Tier Price (INR)', 'YES', 'Number (INR)', '0 for free, or all-inclusive price', '499', 'No hidden gate fees allowed (Consumer Protection Act)'],
    [33, 'Ticket Tier (Repeat per tier)', 'Tier Capacity / Total Seats', 'YES', 'Number', 'Max tickets available', '30', 'Prevents overbooking'],
    [34, 'Ticket Tier (Repeat per tier)', 'Tier Description', 'Optional', 'Text', 'What is included', 'Full workshop access + participation certificate', 'Shown at checkout'],
    [35, 'Ticket Tier (Repeat per tier)', 'Max Tickets Per Order', 'YES', 'Number', 'e.g. 1–10', '4', 'Per-parent booking cap'],
    [36, 'Ticket Tier (Repeat per tier)', 'Includes Activity Kit?', 'Optional', 'Boolean', 'Yes | No', 'Yes', 'Highlights bundled kit on ticket'],
    [37, 'Agenda (Repeat per item)', 'Schedule Time', 'Optional', 'Text', 'e.g. 10:00 AM', '10:00 AM', 'Timeline item start time'],
    [38, 'Agenda (Repeat per item)', 'Schedule Title', 'Optional', 'Text', 'Session heading', 'Welcome & Icebreaker Games', 'Timeline label'],
    [39, 'Agenda (Repeat per item)', 'Speaker / Host', 'Optional', 'Text', 'Name or role', 'Lead Coach', 'Who leads the segment'],
    [40, 'Agenda (Repeat per item)', 'Segment Description', 'Optional', 'Text', 'Brief summary', 'Interactive team warm-up for kids', 'Optional timeline note'],
  ];

  const wsListing = XLSX.utils.aoa_to_sheet([listingHeaders, ...listingRows]);
  wsListing['!cols'] = [
    { wch: 4 }, { wch: 24 }, { wch: 30 }, { wch: 18 }, { wch: 20 }, { wch: 38 }, { wch: 34 }, { wch: 38 },
  ];
  XLSX.utils.book_append_sheet(wb, wsListing, '3. Event, Class & Activity');

  // ==================== SHEET 4: TAX, FEE & LEGAL SUMMARY ====================
  const summaryRows: Array<Array<string | number>> = [
    ['VERNUNT HOST AGREEMENT — COMMERCIAL FEE, TAX RATES & PENALTIES SUMMARY', '', ''],
    ['Agreement Version', HOST_AGREEMENT_VERSION, `Effective Date: ${HOST_AGREEMENT_EFFECTIVE_DATE}`],
    ['Fee Revision Right', 'Changeable anytime as per Vernunt decision', 'Notified via registered Host Email ID or Mobile SMS'],
    ['', '', ''],
    ['FEE / TAX ITEM', 'EXACT RATE', 'DETAILS & EXAMPLE ON ₹100.00 BOOKING'],
    ['Vernunt Platform Fee (Events, Activities & Courts)', `Flat ${HOST_PLATFORM_FEE_PERCENT}%`, '₹10.00 on a ₹100 booking (covers tech, listing, QR pass & standard PG facilitation)'],
    ['Coaching Classes & Recurring Academies Fee', '10% on First Month Fees + 18% GST', '₹100.00 fee + ₹18.00 GST = ₹118.00 on ₹1,000 first month fee (Month 2+ = 0% Vernunt fee unless notified)'],
    ['GST on Vernunt Platform Fee', `${HOST_PLATFORM_FEE_GST_PERCENT}% (9% CGST + 9% SGST intra-state / 18% IGST inter-state)`, '₹1.80 on ₹10.00 fee → Total platform charge = ₹11.80 (11.8% effective)'],
    ['GST TCS (CGST Act § 52)', '0.5% (0.25% CGST + 0.25% SGST / 0.5% IGST)', 'Applies ONLY to GST-registered hosts on net taxable value (filed via GSTR-8; credited to host GST Cash Ledger)'],
    ['Income-tax TDS (§ 194-O / Act 2025 § 393(1))', '0.1% on gross booking value', 'From ₹1 for Companies/LLPs/Firms; exempt up to ₹5L/FY for resident Individuals/HUFs with valid PAN'],
    ['PENALTY — Missing / Invalid PAN (§ 206AA)', '5.0% TDS on gross booking value', '₹5.00 per ₹100 booking (50× higher than 0.1%) if Host fails to furnish valid active PAN/Aadhaar'],
    ['Unregistered Service Provider Threshold', '₹20 Lakh/FY (₹10L special-category states)', 'Notif. 65/2017: Exempt from mandatory GST reg below threshold; must register & inform Vernunt when crossed'],
    ['Recognised Sporting Event Exemption', '0% GST only if ticket ≤ ₹500 AND official body', 'Notif. 12/2017 Entry 81: Only IOA, SAI, National Sports Federations, AIU, SGFI, etc. Private cups are NOT recognised'],
    ['Non-Compliance Penalty Recovery', 'Full actual statutory interest / penalty / late fee', 'Deducted from Host payouts or payable within 7 calendar days if caused by wrong/missing Host tax info'],
    ['Payout Settlement Window', 'T+3 to T+7 business days', 'After verified event/session completion, KYC approval & zero active disputes'],
    ['Host Cancellation Refund SLA', '100% refund within 48 hours', 'Reschedule requires minimum 48 hours advance notice'],
    ['Agreement PDF Copy', 'Auto-emailed on sign-up completion', 'Sent as attached PDF to Host sign-up Email ID & logged in Admin Email Logs'],
  ];

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 42 }, { wch: 38 }, { wch: 68 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, '4. Tax & Fee Summary');

  // ==================== SHEET 5: BLANK HOST DATA ENTRY TEMPLATE ====================
  const templateHeaders = [
    'Representative / Host Full Name *',
    'Organization / Studio Name *',
    'Entity Type (Individual / Sole Prop / Partnership / LLP / Pvt Ltd / Public Ltd) *',
    'Primary Category *',
    'Mobile Number (+91) *',
    'Email ID (for PDF Copy & Notices) *',
    'Street Address *',
    'City *',
    'State *',
    'PIN Code (6 digits) *',
    'Experience (Years)',
    'Host Bio / About',
    'PAN Number * (Avoid 5% TDS Penalty)',
    'Aadhaar (Masked/Last 4 or Verified)',
    'GST Registered? (Yes/No) *',
    'GSTIN (if Yes)',
    'Annual Turnover Slab (<20L / 20L-1Cr / >1Cr)',
    'Website URL',
    'Rep Designation (if Company)',
    'Bank Account Holder Name *',
    'Bank Name *',
    'Bank Account Number *',
    'IFSC Code *',
    'UPI ID (Optional)',
    'Govt ID File Name',
    'Company / GST Cert File Name',
    'Address Proof File Name',
    'Cancelled Cheque File Name',
    'Police Verification File Name',
    'FSSAI License (if food served)',
    'Public Liability Insurance No.',
    'Agreement Accepted? (Yes/No) *',
    'First Listing Type (event/classes/activity)',
    'First Listing Title',
    'Delivery Mode (physical/virtual)',
    'Start Date (YYYY-MM-DD)',
    'End Date (YYYY-MM-DD)',
    'Session Time',
    'Target Age Range',
    'Ticket Price (INR)',
    'Total Seat Capacity',
  ];

  const exampleEntry = [
    'Ananya Rao',
    'SparkKids Art & Robotics Studio',
    'Company',
    'STEM, Coding & Robotics Academy',
    '9876543210',
    'hello@sparkkids.in',
    '14, 7th Main, Indiranagar',
    'Bengaluru',
    'Karnataka',
    '560038',
    '6',
    'Certified robotics & art studio for ages 5–12.',
    'ABCDE1234F',
    'XXXX-XXXX-4321',
    'Yes',
    '29ABCDE1234F1Z5',
    '20L-1Cr',
    'https://sparkkids.in',
    'Director',
    'SparkKids Art & Robotics Studio',
    'HDFC Bank',
    '50200012345678',
    'HDFC0001234',
    'sparkkids@hdfcbank',
    'aadhaar_ananya.pdf',
    'gst_cert.pdf',
    'electricity_bill.pdf',
    'cancelled_cheque.jpg',
    'police_verification.pdf',
    'N/A',
    'PLI-2026-99812',
    'Yes',
    'classes',
    'Weekend Robotics & Coding Camp',
    'physical',
    '2026-11-14',
    '2026-11-15',
    '10:00 AM – 12:30 PM',
    '6–12 Years',
    '499',
    '30',
  ];

  const wsTemplate = XLSX.utils.aoa_to_sheet([
    templateHeaders,
    exampleEntry,
    templateHeaders.map(() => ''),
    templateHeaders.map(() => ''),
    templateHeaders.map(() => ''),
  ]);
  wsTemplate['!cols'] = templateHeaders.map((h) => ({ wch: Math.max(18, Math.min(34, h.length + 2)) }));
  XLSX.utils.book_append_sheet(wb, wsTemplate, '5. Host Data Entry Sheet');

  return wb;
}

export function downloadHostFieldsExcel(): void {
  const wb = buildHostFieldsWorkbook();
  XLSX.writeFile(wb, HOST_FIELDS_EXCEL_FILENAME);
}
