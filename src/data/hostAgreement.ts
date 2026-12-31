export const HOST_PLATFORM_FEE_PERCENT = 10;
export const HOST_COACHING_FIRST_MONTH_FEE_PERCENT = 10;
export const HOST_PLATFORM_FEE_GST_PERCENT = 18;
export const HOST_AGREEMENT_VERSION = '2026-v3.2';
export const HOST_AGREEMENT_EFFECTIVE_DATE = 'October 1, 2026';

export interface HostAgreementData {
  agreementId: string;
  hostName: string;
  organizationName: string;
  entityType: 'Individual' | 'Company' | string;
  category: string;
  email: string;
  phone: string;
  address?: string;
  taxOrRegNumber?: string;
  feePercent: number;
  feeTerms: string;
  acceptedAt: string;
  acceptanceHash: string;
  version: string;
}

export interface HostAgreementSection {
  number: string;
  title: string;
  statutes: string[];
  clauses: string[];
}

export interface ApplicableActEntry {
  act: string;
  relevance: string;
}

export const HOST_AGREEMENT_APPLICABLE_ACTS: ApplicableActEntry[] = [
  {
    act: 'Indian Contract Act, 1872',
    relevance: 'Governs formation, lawful consideration, consent, indemnity (§§ 124–125), force majeure (§ 56), breach remedies (§§ 73–74), and enforceability of this Agreement.'
  },
  {
    act: 'Information Technology Act, 2000 & IT Rules, 2021',
    relevance: 'Governs electronic records, click-wrap/digital execution (§§ 4, 5, 10A), Vernunt’s intermediary safe harbor (§ 79), content takedowns, and Grievance Officer redressal.'
  },
  {
    act: 'Consumer Protection Act, 2019 & E-Commerce Rules, 2020',
    relevance: 'Mandates truthful event/class descriptions, transparent pricing, refund obligations, prohibition of unfair trade practices, and grievance redressal timelines.'
  },
  {
    act: 'Digital Personal Data Protection Act, 2023 (DPDP Act) & DPDP Rules, 2025',
    relevance: 'Governs lawful collection, purpose limitation, security safeguards, notice, erasure, breach reporting (Data Protection Board of India), and strict protection of children’s data (§ 9 verifiable parental consent & ban on tracking/targeted ads).'
  },
  {
    act: 'IT (Reasonable Security Practices & Sensitive Personal Data — SPDI) Rules, 2011',
    relevance: 'Transitional Indian data-security framework governing reasonable security practices, privacy policies, and sensitive personal data (financial/health/ID details) until fully superseded by DPDP Rules.'
  },
  {
    act: 'CERT-In Cyber Security Directions, 2022 (under IT Act, 2000 § 70B(6))',
    relevance: 'Mandates 6-hour cybersecurity incident reporting for covered entities, NTP clock sync, and 180-day rolling log retention for digital booking, check-in, and access systems.'
  },
  {
    act: 'Aadhaar Act, 2016 & Aadhaar Data Security Regulations',
    relevance: 'Restricts collection, photocopying, storage, and disclosure of raw 12-digit Aadhaar numbers or biometrics; requires masked/consent-based identity checks only and prohibits unauthorized sharing.'
  },
  {
    act: 'Protection of Children from Sexual Offences (POCSO) Act, 2012',
    relevance: 'Zero-tolerance child safety mandate, strict background verification of staff/instructors, and compulsory reporting obligations (§ 19) for any suspected offence.'
  },
  {
    act: 'Juvenile Justice (Care and Protection of Children) Act, 2015',
    relevance: 'Prohibits cruelty, corporal punishment, neglect, abandonment, or exploitation of children at any event, workshop, camp, or class.'
  },
  {
    act: 'Bharatiya Nyaya Sanhita (BNS), 2023 & Bharatiya Sakshya Adhiniyam, 2023',
    relevance: 'Covers criminal liability for fraud, negligence, assault, endangerment of life/safety, and admissibility of digital logs, QR check-in records, and signed PDFs as evidence.'
  },
  {
    act: 'Central/State/Integrated GST Acts, 2017 (CGST / SGST / IGST) & Notifications 12/2017, 65/2017',
    relevance: 'Governs 18% GST on platform fees, GST registration thresholds (₹20L service providers / ₹10L special-category states under Notif. 65/2017), invoicing, TCS § 52 (0.5%), and Entry 81 recognised sporting event exemptions.'
  },
  {
    act: 'Income-tax Act, 1961 (§§ 194-O, 194C, 194J, 206AA) & Income-tax Act, 2025 (§ 393(1))',
    relevance: 'Governs e-commerce TDS at 0.1% on gross bookings (5% penal rate under § 206AA if PAN/Aadhaar is missing or inoperative), ₹5 lakh FY threshold for resident Individuals/HUFs, PAN reporting, and annual filings.'
  },
  {
    act: 'Payment and Settlement Systems Act, 2007 & RBI PA/PG Guidelines',
    relevance: 'Governs authorized digital payment processing, escrow/nodal settlement timelines, chargebacks, and lawful reversal/refund mechanics.'
  },
  {
    act: 'Prevention of Money Laundering Act, 2002 (PMLA)',
    relevance: 'Prohibits fictitious bookings, wash transactions, structuring, laundering, and requires accurate KYC identity/bank account verification prior to payouts.'
  },
  {
    act: 'Food Safety and Standards Act, 2006 (FSSAI)',
    relevance: 'Mandatory whenever any event, birthday workshop, camp, or class supplies, serves, or sells snacks, meals, beverages, or edible samples to children or families.'
  },
  {
    act: 'Public Liability Insurance Act, 1991 & State Fire/Safety Acts',
    relevance: 'Establishes venue safety duty of care, fire exits, functional extinguishers, emergency medical readiness, and civil liability protections for public/group gatherings.'
  },
  {
    act: 'National Building Code of India, 2016 & Municipal/Police Venue By-Laws',
    relevance: 'Covers occupancy limits, child-safe electrical/structural standards, crowd management, acoustic limits, and local municipal/police permissions for gatherings.'
  },
  {
    act: 'Copyright Act, 1957 & Trade Marks Act, 1999',
    relevance: 'Requires valid rights/licenses for music, performances, logos, curriculum materials, and prohibits infringing third-party intellectual property.'
  },
  {
    act: 'Legal Metrology Act, 2009 & Packaged Commodities Rules',
    relevance: 'Applies to any kits, merchandise, uniforms, books, or packaged materials sold or bundled with classes, camps, or workshops.'
  },
  {
    act: 'Companies Act, 2013 / LLP Act, 2008 / Indian Partnership Act, 1932 / Shops & Establishments Acts',
    relevance: 'Governs corporate, LLP, and partnership firm legal identity, signing authority, entity registration, employment compliance, and commercial premises operation for Hosts and academies.'
  },
  {
    act: 'Arbitration and Conciliation Act, 1996 (as amended)',
    relevance: 'Governs binding dispute resolution and arbitration proceedings seated in Bengaluru, Karnataka, conducted in the English language.'
  },
  {
    act: 'ASCI Code & NCPCR Child Safety Guidelines',
    relevance: 'Governs truthful promotional claims, honest disclosures for kids’ activities, and child dignity protections in event advertising and photography.'
  }
];

export const HOST_AGREEMENT_SECTIONS: HostAgreementSection[] = [
  {
    number: '1',
    title: 'Preamble, Contracting Parties, Legal Capacity & Binding Effect',
    statutes: ['Indian Contract Act, 1872 (§§ 10, 11, 13, 14)', 'Companies Act, 2013', 'LLP Act, 2008', 'Indian Partnership Act, 1932'],
    clauses: [
      '1.1 This Events, Activities & Classes Host Master Service Agreement ("Agreement") is an electronic record and legally binding contract entered into between Vernunt Ventures LLP ("Vernunt", "Platform", "We", "Us", or "Our"), having its registered office at Ground Floor, 7th Main, Narayana Nagar 2nd Block, Bengaluru, Karnataka – 560062, India, and the registering individual, instructor, academy, studio, event organizer, or legal entity ("Host", "Organizer", "You", or "Your") submitting registration credentials on Vernunt.',
      '1.2 This Agreement governs Your right to list, promote, market, accept registrations, sell tickets, enroll students/participants, collect digital payments, verify QR check-ins, and conduct kids’ or family events, workshops, camps, sports meets, cultural programs, activities, and recurring/one-time classes (collectively, "Listings" or "Programs") via the Vernunt web, mobile, and partner applications.',
      '1.3 By checking the acceptance box, clicking "Accept & Agree", or completing Host registration on Vernunt, You expressly represent and warrant that: (a) if an individual, You are at least eighteen (18) years of age and legally competent to contract under Section 11 of the Indian Contract Act, 1872; (b) if acting on behalf of a company, LLP, partnership, trust, society, or sole proprietorship, You hold full lawful authority to bind such entity; (c) Your consent is free, informed, and given without coercion, undue influence, fraud, or misrepresentation; and (d) all identity, contact, tax, bank, venue, and qualification details furnished by You are true, complete, current, and accurate.',
      '1.4 This Agreement supersedes any prior informal discussions, brochures, or verbal representations regarding Host onboarding, platform fees, or payout mechanics, and shall remain binding for as long as You maintain a Host account, active Listing, pending booking, or unsettled payout balance on Vernunt.'
    ]
  },
  {
    number: '2',
    title: 'Scope of Platform, Technology License & Intermediary Status',
    statutes: ['Information Technology Act, 2000 (§§ 2(1)(w), 79)', 'IT (Intermediary Guidelines) Rules, 2021'],
    clauses: [
      '2.1 Vernunt operates strictly as an online discovery, booking, ticketing, scheduling, payment-facilitation, and trust-and-safety intermediary platform within the meaning of Section 2(1)(w) of the Information Technology Act, 2000, and claims statutory intermediary protections under Section 79 thereof read with the IT Rules, 2021.',
      '2.2 Vernunt does NOT own, organize, direct, control, manage, supervise, or operate Your venue, instructors, staff, curriculum, food, transport, or physical events/classes unless explicitly contracted under a separate written co-production agreement signed by an authorized partner of Vernunt Ventures LLP.',
      '2.3 Subject to Your continuous compliance with this Agreement and Admin verification/approval, Vernunt grants You a limited, non-exclusive, revocable, non-transferable, non-sublicensable license to access the Host Dashboard solely to create, manage, and fulfill approved Listings.',
      '2.4 Vernunt reserves complete editorial, ranking, visibility, approval, rejection, and delisting discretion over all Listings, including the right to pause or remove any Listing that raises safety, legal, quality, pricing, intellectual property, or community-trust concerns, without incurring liability for lost anticipated bookings.'
    ]
  },
  {
    number: '3',
    title: 'Commercial Terms — Flat 10% + Taxes Platform Fee, Exact Tax Rates, Penalties & Fee Revision Rights',
    statutes: ['Indian Contract Act, 1872 (§ 25)', 'CGST / SGST / IGST Acts, 2017 (§ 52, Notif. 12/2017 & 65/2017)', 'Income-tax Act, 1961 (§§ 194-O, 206AA)', 'Income-tax Act, 2025 (§ 393(1))'],
    clauses: [
      '3.1 Flat 10% + Applicable Taxes Platform Fee (Events, Workshops, Activities & Sports Court Bookings): For every confirmed, paid booking, ticket purchase, pass sale, trial session, workshop seat, camp registration, or sports court slot transacted through Vernunt, Vernunt charges a FLAT 10% (ten percent) platform fee PLUS applicable taxes ("Platform Fee & Taxes") calculated on the gross transaction/booking value paid by the parent, guardian, or attendee. Specifically, Goods and Services Tax (GST) at 18% (9% CGST + 9% SGST for intra-state Karnataka supplies, or 18% IGST for inter-state supplies) is charged OVER AND ABOVE the flat 10% Platform Fee (effective total platform charge of 11.8% of gross booking value, i.e., on a ₹100.00 booking: ₹10.00 Platform Fee + ₹1.80 GST = ₹11.80). The base 10% Platform Fee covers Vernunt platform technology, discovery listing, ticketing, QR pass generation, notification, and standard payment-gateway facilitation charges (unless a separate written add-on agreement applies for optional paid ads, SMS packs, or hardware).',
      '3.1(b) Coaching Classes & Recurring Academies — 10% on First Month’s Fees: For all ongoing/recurring coaching classes, sports coaching academies, tuition, music, dance, art, STEM/robotics, chess, skating, martial arts, and similar monthly programs, Vernunt charges a ONE-TIME Platform Fee of 10% (ten percent) on the FIRST MONTH’S FEES PLUS 18% GST on the fee (effective 11.8% of the first month’s fee, i.e., on a ₹1,000.00 first-month class fee: ₹100.00 Platform Fee + ₹18.00 GST = ₹118.00) per newly enrolled student/participant acquired through Vernunt. From Month 2 onwards of continuous enrollment for the same student in the same batch, Vernunt charges ZERO (0%) recurring platform commission unless revised via prior Email/SMS notice under Clause 3.4. For clarity, any one-time trial class, standalone workshop, or sports court booking remains subject to Clause 3.1 above.',
      '3.2 Automatic Deduction & Settlement Statement: The applicable Platform Fee (10% on bookings, or 10% on the first month’s fee for coaching classes), GST on the Platform Fee (18% of fee = 1.8% of gross amount), any refunds/chargebacks, and applicable statutory deductions (GST TCS § 52 and/or Income-tax TDS § 194-O / § 393(1)) shall be deducted automatically at source from the gross booking proceeds prior to computing Net Host Payouts. Vernunt shall issue a digital settlement summary and tax invoice reflecting each line item.',
      '3.3 Right to Change Platform Fee Anytime at Vernunt’s Sole Discretion: YOU EXPRESSLY ACKNOWLEDGE AND AGREE THAT THE PLATFORM FEE (CURRENTLY FLAT 10% + APPLICABLE TAXES) IS SUBJECT TO CHANGE AT ANY TIME, INCLUDING INCREASES, DECREASES, TIERED STRUCTURES, CATEGORY-SPECIFIC RATES, MINIMUM FEES, OR CONVENIENCE CHARGES, SOLELY AS PER VERNUNT’S BUSINESS DECISION. Vernunt may revise the fee structure whenever it deems necessary (for example, due to regulatory updates, payment network costs, tax changes, feature upgrades, or market conditions).',
      '3.4 Notification of Fee Changes via Email or SMS: Whenever Vernunt modifies the Platform Fee or commercial fee structure, Vernunt will notify You via the registered Email ID and/or registered Mobile Number (SMS) linked to Your Host account. Such notice shall constitute valid, sufficient, and binding notice under this Agreement. It is Your sole responsibility to keep Your Email ID and Mobile Number active, valid, and monitored. Any revised fee shall apply prospectively to bookings created on or after the effective date stated in the Email/SMS notice. If You continue to keep Listings live, accept new bookings, or access Host services after the notified effective date, You shall be deemed to have unconditionally accepted the revised fee. If You disagree with a revised fee, Your sole remedy is to pause or withdraw future Listings and request account closure prior to the effective date (all pre-existing confirmed bookings must still be honored at the fee applicable when booked).',
      '3.5 Exact Statutory Tax Rates (GST, TCS & TDS — Pass-Through Deductions): (a) GST on Platform Fee: 18% (9% CGST + 9% SGST intra-state Karnataka / 18% IGST inter-state) charged in addition to the flat 10% fee; (b) GST Tax Collected at Source (TCS) under Section 52 of the CGST Act, 2017: 0.5% (0.25% CGST + 0.25% SGST intra-state; 0.5% IGST inter-state) on the net taxable value of supplies by GST-registered Hosts, deposited by Vernunt via Form GSTR-8 by the 10th of the succeeding month (claimable as credit in Your GST Electronic Cash Ledger). TCS is NOT deducted from unregistered service-provider Hosts exempt under Notification No. 65/2017; (c) Income-tax TDS under Section 194-O of the Income-tax Act, 1961 (re-codified as Section 393(1) of the Income-tax Act, 2025, effective April 1, 2026): 0.1% on gross booking value — applicable from ₹1 for Companies, LLPs, Partnership Firms, and other non-individual entities, and exempt up to ₹5,00,000 per financial year for resident Individuals/HUFs who furnish a valid, active PAN or Aadhaar (claimable as credit in Form 26AS / AIS).',
      '3.6 PENALTY RATE — Missing / Invalid / Inoperative PAN (Section 206AA): If You fail to furnish a valid, active PAN or Aadhaar (or if Your PAN is inoperative/unlinked with Aadhaar), Vernunt is legally MANDATED under Section 206AA of the Income-tax Act, 1961 (and corresponding provisions of the Income-tax Act, 2025) to deduct TDS at the higher PENAL rate of 5% (fifty times the standard 0.1% rate) on the gross booking value instead of 0.1%.',
      '3.7 Host GST Liability, ₹20 Lakh Threshold & Recognised Sports Clarification: You are solely responsible for determining whether Your events, workshops, or classes attract GST or local municipal taxes, displaying accurate tax-inclusive prices to parents/attendees, and issuing valid invoices/receipts. Under GST Notification No. 65/2017, service providers with aggregate all-India annual turnover below ₹20,00,000 (₹10,00,000 in special-category states) are exempt from mandatory GST registration solely for listing on Vernunt; however, You MUST register for GST and immediately update Your GSTIN on Vernunt the moment Your combined online + offline turnover crosses the statutory threshold. For clarity under GST Notification No. 12/2017 (Entry 81), private tournaments, academy cups, and weekend kids’ events do NOT qualify as "recognised sporting events" (which are exempt only up to ₹500/ticket when organised by IOA, SAI, recognised National Sports Federations, AIU, SGFI, etc., with district/state/national representation).',
      '3.8 Tax Non-Compliance Recovery & Penalty Indemnity: If any tax authority imposes any statutory penalty, late fee, interest (including under GST or Income-tax laws), demand, disallowance, or reassessment on Vernunt arising from missing, inaccurate, expired, or delayed PAN, GSTIN, turnover declarations, entity constitution, or tax classification submitted by You, You agree to indemnify Vernunt in full. Vernunt is expressly authorized to recover such penalty, interest, and reasonable compliance costs directly from Your pending/future payouts or demand reimbursement payable within seven (7) calendar days.'
    ]
  },
  {
    number: '4',
    title: 'Payout Settlements, Holding Periods, Chargebacks, Reserves & Set-Off',
    statutes: ['Payment and Settlement Systems Act, 2007', 'RBI Payment Aggregator Guidelines', 'Indian Contract Act, 1872 (§ 171)'],
    clauses: [
      '4.1 Verified Bank Requirement: All payouts are transferred exclusively via authorized banking channels (NEFT/IMPS/RTGS/UPI) to the verified bank account belonging to the Host or authorized legal entity named in Your KYC profile. Vernunt may withhold disbursements until KYC verification, PAN validation, bank confirmation, and Agreement execution are complete.',
      '4.2 Settlement Cycle & Escrow Safeguard: To protect families against event cancellations, instructor no-shows, fraud, and payment disputes, Net Host Payouts for one-time events/workshops are ordinarily released after successful completion of the scheduled event/session and expiration of the standard verification window (typically T+3 to T+7 business days post-completion, excluding bank holidays). For recurring classes/series, Vernunt may release pro-rata milestone payouts aligned to verified session delivery.',
      '4.3 Chargebacks, Disputes & Refunds: If a parent or bank initiates a payment dispute, UPI reversal, credit-card chargeback, fraud claim, or valid Consumer Protection refund request, Vernunt is authorized to freeze, debit, deduct, or set off the disputed amount (plus any actual bank/payment-network dispute fee) against Your pending or future payouts. If Your payout balance is insufficient, You agree to reimburse Vernunt the shortfall within seven (7) calendar days of written demand.',
      '4.4 Rolling Reserve for Elevated Risk: Where Vernunt reasonably detects high cancellation rates, repeated attendee complaints, unusually high ticket values, new unverified accounts, or suspected policy breaches, Vernunt may temporarily hold up to twenty-five percent (25%) (or 100% in fraud/safety investigations) of gross payouts for up to ninety (90) days to satisfy potential attendee refunds or statutory liabilities.'
    ]
  },
  {
    number: '5',
    title: 'Listing Accuracy, Pricing Integrity, Consumer Protection & Transparency',
    statutes: ['Consumer Protection Act, 2019', 'Consumer Protection (E-Commerce) Rules, 2020', 'Legal Metrology Act, 2009'],
    clauses: [
      '5.1 Every Listing published by You must be completely truthful, accurate, non-misleading, and specific regarding: title, activity type, age eligibility, exact venue address/pin code or live meeting link, date/time/duration, instructor credentials, maximum batch size, language of instruction, materials included vs. excluded, dress code, allergy/safety disclaimers, and full cancellation/refund rules.',
      '5.2 Drip Pricing & Hidden Fees Prohibited: The ticket/class price displayed on Vernunt must be the complete, all-inclusive price payable by the attendee. You shall NOT demand undisclosed cash surcharges, mandatory kit fees, venue entry fees, registration charges, or off-platform top-ups at the gate or during class.',
      '5.3 Curriculum & Instructor Substitution: Promised supplies, kits, certificates, uniforms, snacks, or workshop deliverables must be provided in clean, safe, new condition as advertised. If an advertised lead instructor cannot attend due to emergency, You must notify attendees in advance and deploy an equally qualified, background-verified substitute, or offer a full refund.',
      '5.4 Packaged Merchandise Compliance: If You sell or bundle physical kits, books, art packs, toys, or merchandise, such items must be non-toxic, age-appropriate, free of choking/sharp hazards, and compliant with BIS safety standards (IS 9873 where applicable) and Legal Metrology (Packaged Commodities) Rules.'
    ]
  },
  {
    number: '6',
    title: 'Rescheduling, Cancellations, Force Majeure & Refund Guarantee',
    statutes: ['Indian Contract Act, 1872 (§§ 32, 56, 73, 74)', 'Consumer Protection Act, 2019'],
    clauses: [
      '6.1 Advance Rescheduling Notice: Any change to event date, start time, duration, venue, or delivery mode (e.g., offline to online) must be notified through Vernunt at least forty-eight (48) hours prior to scheduled start (except sudden extreme weather/official emergency). Whenever a reschedule inconveniences an attendee, the attendee has the unconditional right to elect a 100% refund.',
      '6.2 Host-Initiated Cancellation & Automatic Refunds: If You cancel any event, workshop, camp, or class session for any reason, You must trigger cancellation immediately via the Host Dashboard and authorize 100% full refunds to all affected attendees within forty-eight (48) hours (pro-rata refund for cancelled sessions within a multi-session class package). In such event, Vernunt reserves the right to deduct refund amounts and any non-recoverable payment processing costs from Your balance.',
      '6.3 Attendee-Initiated Cancellations: You must honor the cancellation/refund policy clearly published on Your Listing at the time of booking. Retroactively tightening a cancellation policy for already-confirmed bookings is strictly prohibited.',
      '6.4 Force Majeure: Neither Party shall be liable for delay or cancellation caused solely by bona fide Force Majeure events beyond reasonable control (natural disasters, earthquakes, floods, riots, war, statutory lockdowns, or government prohibitory orders). However, even in Force Majeure, You must offer attendees either a rescheduled comparable date within ninety (90) days OR a full/unutilized credit/refund consistent with applicable consumer law.'
    ]
  },
  {
    number: '7',
    title: 'Child Safety, Active Supervision, Anti-Abuse & Zero-Tolerance Protocol',
    statutes: ['POCSO Act, 2012 (§ 19 Mandatory Reporting)', 'Juvenile Justice Act, 2015', 'Bharatiya Nyaya Sanhita, 2023', 'NCPCR Guidelines'],
    clauses: [
      '7.1 Paramount Priority: The safety, dignity, physical security, and psychological wellbeing of every child participating in a Vernunt-listed Listing is absolute and non-negotiable.',
      '7.2 Adult-to-Child Supervision Ratios: For drop-off workshops, camps, or activities involving minors, You shall maintain a minimum active supervision ratio of at least 1 qualified adult chaperone/coach per 10 children (and tighter ratios such as 1:4 for infants or 1:6 for toddlers/swimming/high-mobility sports). Zero child shall be left unattended at any time during arrival, session, washroom breaks, or dispersal.',
      '7.3 Staff Background Checks & Identity Verification: You warrant that every coach, teacher, volunteer, coordinator, helper, and venue guard assigned to interact with children has been thoroughly vetted with valid government photo ID (Aadhaar/Passport/Driving License) and, where engaged in recurring or drop-off child programs, verified police background clearance and absence of any criminal or child-offence record.',
      '7.4 Zero Corporal Punishment & Anti-Harassment Code: Physical discipline, striking, shaking, verbal abuse, shaming, bullying, humiliation, discrimination, forced performance, or inappropriate touching of any kind is strictly prohibited.',
      '7.5 Strict Handover & Gate Release (Drop-Off Programs): A child attending a drop-off session shall be released ONLY to the registered parent/guardian verified via OTP/QR pass/photo ID, or to an alternate adult explicitly pre-authorized in writing by the parent. Under NO circumstances shall a child be released to an unauthorized third party or permitted to leave premises unaccompanied.',
      '7.6 Mandatory Reporting Under POCSO Act, 2012: You and Your staff acknowledge the statutory duty under Section 19 of the POCSO Act, 2012, to immediately report any knowledge or reasonable apprehension of a sexual offence or abuse against a child to the Special Juvenile Police Unit / local police (Childline 1098 / Emergency 112) and immediately notify Vernunt Trust & Safety. Failure to report is a punishable statutory offence.',
      '7.7 Lost / Unaccompanied Child Reunification: Any missing or unaccompanied child incident triggers immediate venue exit lockdown, direct parent telephone escalation, and safety incident logging within 180 seconds, followed by a written report to Vernunt within twelve (12) hours.'
    ]
  },
  {
    number: '8',
    title: 'Venue Safety, Fire Compliance, First-Aid, Medical Readiness & Food Hygiene',
    statutes: ['Disaster Management Act, 2005', 'National Building Code, 2016', 'State Fire Services Acts', 'FSSAI Act, 2006', 'Public Liability Insurance Act, 1991'],
    clauses: [
      '8.1 Structural & Fire Safety: You represent that every physical venue used for Your Listings possesses safe flooring, child-safe electrical sockets/wiring, secure railings/stairs/balconies, clean drinking water, sanitized washrooms, unobstructed clearly marked emergency exits, compliant fire extinguishers, and valid occupancy limits.',
      '8.2 First-Aid & Emergency Response: A fully stocked pediatric-appropriate first-aid kit must be maintained on site during every session. For high-energy sports, skating, gymnastics, martial arts, swimming, or outdoor adventure camps, a certified first-aid responder/nurse and pre-identified nearest pediatric hospital/ambulance contact must be on active standby.',
      '8.3 Immediate Parent Medical Escalation: Upon any fever (>100°F), allergic reaction, fall, bleeding, fainting, breathing difficulty, or injury, You must immediately render basic care, notify the parent/guardian by direct phone call within five (5) minutes, and arrange emergency medical transport without delay if clinically indicated.',
      '8.4 Food & Beverage Safety (FSSAI): If snacks, refreshments, birthday cakes, meals, or drinks are offered, cooked, or sold, You must comply strictly with the Food Safety and Standards Act, 2006 (FSSAI licensing/registration as applicable), maintain hygienic preparation standards, use clean potable water, and prominently disclose common allergens (peanuts, tree nuts, dairy, gluten, egg, soy).',
      '8.5 Insurance Recommendation & Liability: You are strongly advised to maintain valid Public Liability / General Commercial Liability insurance covering bodily injury, property damage, and participant safety at Your venues.'
    ]
  },
  {
    number: '9',
    title: 'QR Gate Check-In, Attendance Verification & Audit Logs',
    statutes: ['Bharatiya Sakshya Adhiniyam, 2023', 'IT Act, 2000'],
    clauses: [
      '9.1 You agree to honor every valid Vernunt booking pass/QR ticket presented by a registered attendee and verify entry promptly (target check-in under 3 seconds per ticket) using Vernunt’s check-in scanner or attendance sheet.',
      '9.2 You must maintain accurate digital/manual attendance logs reflecting entry/exit times for drop-off programs for at least one hundred eighty (180) days for safety audits, refund dispute verification, and statutory inquiries.',
      '9.3 Deliberately overbooking beyond venue safety capacity or refusing entry to a valid ticket holder without lawful safety justification constitutes a material breach entitling the attendee to an immediate full refund plus goodwill compensation borne by You.'
    ]
  },
  {
    number: '10',
    title: 'Personal Data Protection, Children’s Privacy, Aadhaar Masking & Cybersecurity',
    statutes: ['DPDP Act, 2023 (§ 9 Children’s Data) & DPDP Rules, 2025', 'IT (SPDI) Rules, 2011', 'CERT-In Directions, 2022 (§ 70B(6))', 'Aadhaar Act, 2016'],
    clauses: [
      '10.1 Limited Purpose Data License: Attendee and parent data shared with You through Vernunt (such as name, child age, emergency contact, booking notes, allergy alerts) is provided strictly and exclusively for delivering the booked event/class and handling emergencies.',
      '10.2 Prohibition on Misuse & Spam: You shall NOT sell, rent, disclose, export, transfer, or share attendee/parent contact data with any third party, sponsor, marketer, WhatsApp broadcast list, or external database without explicit, separate, informed consent from the parent.',
      '10.3 Strict Protection of Children’s Data (DPDP Act § 9 & DPDP Rules, 2025): You shall NOT undertake tracking, behavioral monitoring, profiling, or targeted advertising directed at children, nor process any child’s personal data in a manner likely to cause detrimental effect on the well-being of the child.',
      '10.4 Aadhaar Masking & KYC Minimization (Aadhaar Act, 2016): Where identity verification is necessary at the gate or during onboarding, You shall rely solely on Vernunt QR pass verification or masked/consent-based ID viewing. You strictly shall NOT photocopy, photograph, store, share, or retain raw 12-digit Aadhaar numbers or biometric data of parents, guardians, or children.',
      '10.5 Cybersecurity Incident Reporting, Log Retention & Breach Notice (CERT-In Directions, 2022 & DPDP Rules): You must implement reasonable technical and physical safeguards (IT SPDI Rules, 2011). Any suspected data leak, unauthorized access, ransomware/cyber incident, or lost device containing attendee details must be reported immediately to Vernunt (support@vernunt.com) within six (6) hours so statutory CERT-In / Data Protection Board notifications can be met where applicable. Booking/access logs must be kept secure for at least 180 days (synchronized clocks) and attendee personal data must be permanently deleted/shredded once no longer legally required.'
    ]
  },
  {
    number: '11',
    title: 'Intellectual Property, Music/Content Licenses & Photography of Children',
    statutes: ['Copyright Act, 1957', 'Trade Marks Act, 1999', 'ASCI Code'],
    clauses: [
      '11.1 Your Content Warranty: You warrant that all photos, videos, logos, banners, descriptions, curriculum handouts, and trademarks uploaded to Vernunt are either wholly owned by You or validly licensed, and do not infringe third-party copyright, trademark, privacy, or publicity rights.',
      '11.2 Public Performance & Music Licenses: Where Your event plays copyrighted music or performs scripted works publicly, You are solely responsible for obtaining required licenses (such as PPL/IPRS/Novex or relevant copyright society clearances).',
      '11.3 Grant of Promotional License to Vernunt: You grant Vernunt a non-exclusive, worldwide, royalty-free license to display, format, distribute, and promote Your Listing text, venue imagery, logo, and public promotional assets across the Vernunt platform, emails, social channels, search engines, and marketing campaigns solely to market Your Listings and the Vernunt ecosystem.',
      '11.4 Zero Unauthorized Posting of Children’s Photos: You must obtain explicit prior parental consent before photographing, recording, livestreaming, or publishing any recognizable image or video of a minor on social media, websites, or promotional brochures. Any parent objecting to photography must be respected immediately.'
    ]
  },
  {
    number: '12',
    title: 'Non-Circumvention, Anti-Fraud, Anti-Money Laundering & Prohibited Activities',
    statutes: ['Prevention of Money Laundering Act, 2002 (PMLA)', 'Indian Contract Act, 1872 (§ 23)'],
    clauses: [
      '12.1 Non-Circumvention of Platform Fee: You shall NOT use Vernunt solely to generate leads and then solicit, induce, or redirect Vernunt users to book, pay offline/via personal UPI, or register outside Vernunt in order to evade or circumvent the applicable Platform Fee (currently flat 10% + applicable taxes on events/activities/courts, and 10% + applicable taxes on the first month’s fees for coaching classes and recurring academies) for any student, attendee, event, workshop, or coaching enrollment discovered via Vernunt.',
      '12.2 Prohibited Activities & Content: You strictly shall NOT list or permit: (a) alcohol, tobacco, vaping, narcotics, weapons, fireworks, or hazardous materials at kids/family events; (b) gambling, lotteries, unauthorized raffles, or illegal wagering; (c) hate speech, sexually explicit content, dangerous unregulated stunts, or exploitation; (d) fake reviews, dummy bookings, artificial price inflation, or money laundering transactions; or (e) misleading medical/clinical claims without active statutory medical registration.',
      '12.3 Audit Cooperation: Vernunt may audit booking discrepancies, refund spikes, or circumvention complaints, and You agree to cooperate in good faith by providing supporting attendance or receipt records within five (5) business days.'
    ]
  },
  {
    number: '13',
    title: 'Independent Contractor Status, Permits & Employment Compliance',
    statutes: ['Indian Contract Act, 1872', 'Code on Wages, 2019', 'Shops & Establishments Acts'],
    clauses: [
      '13.1 Relationship of Parties: You operate strictly as an independent contractor and independent principal seller/organizer. Nothing in this Agreement creates an employment relationship, partnership, agency, franchise, fiduciary duty, or joint venture between You and Vernunt.',
      '13.2 Permits & Licenses: You are solely responsible for obtaining and keeping current all statutory licenses, municipal permissions, police NOCs, society approvals, school permissions, fire clearances, FSSAI registrations, GST registrations, and instructor certifications required for Your Programs.',
      '13.3 Staff & Labor Obligations: You bear sole responsibility for hiring, training, compensating, insuring, and supervising Your own employees, trainers, contractors, and volunteers in compliance with all applicable Indian labor laws.'
    ]
  },
  {
    number: '14',
    title: 'Indemnification, Hold Harmless & Limitation of Liability',
    statutes: ['Indian Contract Act, 1872 (§§ 124–125, 73)'],
    clauses: [
      '14.1 Broad Host Indemnity: You agree to indemnify, defend, and hold harmless Vernunt Ventures LLP, its designated partners, directors, employees, officers, affiliates, and licensors from and against any and all claims, demands, complaints, regulatory notices, fines, penalties, damages, losses, bodily injuries, property damage, deaths, legal fees, chargebacks, and expenses arising out of or relating to: (a) Your events, classes, workshops, venues, equipment, food, transport, or staff acts/omissions; (b) any injury, illness, negligence, abuse, or safety incident involving an attendee or child; (c) breach of this Agreement or violation of any applicable Indian law/statute; (d) intellectual property or privacy/DPDP infringement; or (e) tax, GST, TDS, or employment non-compliance.',
      '14.2 Limitation of Vernunt’s Liability: To the maximum extent permitted by law, Vernunt shall NOT be liable for any indirect, incidental, punitive, special, or consequential damages, including lost profits, lost bookings, goodwill damage, or service interruptions. Vernunt’s total aggregate cumulative liability arising out of or relating to this Agreement or any Listing shall never exceed the net Platform Fee actually retained by Vernunt from the specific booking giving rise to the claim during the preceding three (3) months (or INR 5,000, whichever is lower).'
    ]
  },
  {
    number: '15',
    title: 'Suspension, Delisting, Termination, Breach Remedies & Survival',
    statutes: ['Indian Contract Act, 1872 (§ 39)'],
    clauses: [
      '15.1 Graduated Remedies: Depending on severity, Vernunt may issue written warnings, temporarily pause/hide Listings, restrict ticket sales, withhold payouts pending cure, impose refund deductions, or permanently terminate Your Host account without prior notice for: child safety breaches, suspected POCSO/JJ Act violations, fraud, fee circumvention, repeated cancellations, false KYC documents, regulatory orders, or material breaches of this Agreement.',
      '15.2 Voluntary Termination: Either Party may terminate this Agreement upon thirty (30) days’ written notice via registered email (support@vernunt.com), provided that You must honor and fulfill all already-confirmed bookings or issue 100% attendee refunds prior to final settlement closure.',
      '15.3 Survival: Clauses relating to Platform Fees due, Tax compliance, Child Safety reporting, Confidentiality & DPDP Data Protection, Intellectual Property, Non-Circumvention, Indemnification, Limitation of Liability, Governing Law, and Arbitration shall survive expiration or termination of this Agreement indefinitely.'
    ]
  },
  {
    number: '16',
    title: 'Governing Law, Exclusive Jurisdiction, Grievance Officer & Arbitration',
    statutes: ['Arbitration and Conciliation Act, 1996', 'IT Rules, 2021', 'E-Commerce Rules, 2020'],
    clauses: [
      '16.1 Governing Law: This Agreement and all disputes arising therefrom shall be governed by, construed, and enforced strictly in accordance with the laws of the Republic of India.',
      '16.2 Grievance Redressal & Amicable Resolution: Before initiating formal legal action, Parties shall attempt good-faith resolution by notifying Vernunt’s Grievance Desk at support@vernunt.com (acknowledgment within 24–48 hours; resolution effort within 15–30 days as aligned with IT Rules, 2021 and Consumer Protection (E-Commerce) Rules, 2020).',
      '16.3 Binding Arbitration: Any dispute, controversy, or claim not amicably resolved within thirty (30) days shall be referred to and finally resolved by binding arbitration under the Arbitration and Conciliation Act, 1996 (as amended), conducted by a sole arbitrator mutually appointed (or appointed in accordance with the Act). The seat and venue of arbitration shall be Bengaluru, Karnataka, India, and the proceedings shall be conducted exclusively in the English language.',
      '16.4 Exclusive Courts Jurisdiction: Subject to the arbitration clause above, courts of competent jurisdiction in Bengaluru, Karnataka, India shall have exclusive jurisdiction over interim reliefs, enforcement, and connected proceedings.'
    ]
  },
  {
    number: '17',
    title: 'Electronic Signature, Amendments, Severability, Assignment & Notices',
    statutes: ['Information Technology Act, 2000 (§§ 4, 5, 10A)', 'Bharatiya Sakshya Adhiniyam, 2023'],
    clauses: [
      '17.1 Legal Validity of Electronic Execution: Pursuant to Section 10A of the Information Technology Act, 2000, this Agreement executed electronically via checkbox/OTP/digital confirmation is legally valid, binding, and enforceable as if signed in ink on stamp paper. Server logs, OTP verification timestamps, acceptance hashes, IP metadata, and the emailed PDF copy constitute admissible electronic evidence under the Bharatiya Sakshya Adhiniyam, 2023.',
      '17.2 Modifications & Fee/Policy Updates: Vernunt may update this Agreement, safety standards, or the Platform Fee (currently flat 10% + applicable taxes) at any time as per Vernunt’s decision. Notice of material updates or fee changes will be dispatched to Your registered Email ID and/or Mobile Number via SMS. Continued use after notice constitutes binding acceptance.',
      '17.3 Electronic Notices: All official legal and commercial notices shall be sent to You at the Email ID or Mobile Number submitted during sign-up, and to Vernunt at support@vernunt.com (Vernunt Ventures LLP, Bengaluru).',
      '17.4 Severability, Waiver & Assignment: If any provision of this Agreement is held invalid or unenforceable by a court of competent jurisdiction, the remaining provisions shall continue in full force and effect. Failure by Vernunt to enforce any term does not constitute a waiver thereof. You may not assign or transfer Your rights or obligations without Vernunt’s prior written consent; Vernunt may assign this Agreement in connection with a merger, acquisition, restructuring, or transfer of business assets.'
    ]
  },
  {
    number: '18',
    title: 'Schedule B — Commercial Fee, Exact Tax Rates, Penalties & Settlement Matrix',
    statutes: ['CGST Act, 2017 (§ 52)', 'Income-tax Act, 1961 (§§ 194-O, 206AA)', 'Income-tax Act, 2025 (§ 393(1))', 'RBI Guidelines'],
    clauses: [
      '• Standard Platform Fee (Events, Workshops, Activities & Sports Courts): FLAT 10% + APPLICABLE TAXES (18% GST on platform fee = 9% CGST + 9% SGST intra-state Karnataka / 18% IGST inter-state; effective total 11.8% on Gross Booking Value). Example on ₹100.00 booking: ₹10.00 fee + ₹1.80 GST = ₹11.80.',
      '• Coaching Classes & Recurring Academies Fee: 10% ON FIRST MONTH’S FEES + 18% GST on the fee (effective 11.8% of Month 1 fee per newly enrolled student). Example on ₹1,000.00 first month fee: ₹100.00 fee + ₹18.00 GST = ₹118.00. Month 2+ renewals: 0% Vernunt commission unless notified via Email/SMS.',
      '• GST TCS (CGST Act § 52): 0.5% (0.25% CGST + 0.25% SGST intra-state; 0.5% IGST inter-state) on net taxable value — applicable ONLY to GST-registered Hosts (deposited via Form GSTR-8 by the 10th of next month; claimable as GST Cash Ledger credit).',
      '• Income-tax TDS (§ 194-O / § 393(1) of Income-tax Act, 2025): 0.1% on gross booking value — from ₹1 for Companies/LLPs/Firms; exempt up to ₹5,00,000/FY for resident Individuals/HUFs with valid PAN/Aadhaar (claimable in Form 26AS / AIS).',
      '• Missing / Invalid PAN Penalty Rate (§ 206AA): 5% TDS on gross booking value (instead of 0.1%) if valid, active PAN/Aadhaar is not furnished.',
      '• Unregistered Host Threshold (Notif. 65/2017): Service-provider Hosts below ₹20 lakh annual all-India turnover (₹10 lakh special-category states) need not hold GST registration, but must register and notify Vernunt immediately upon crossing the threshold.',
      '• Tax Non-Compliance Recovery: Any statutory interest, late fee, or penalty levied on Vernunt due to inaccurate/missing Host tax details (PAN/GSTIN/turnover) is recoverable from Host payouts or payable within 7 days.',
      '• Fee Revision Right: Platform Fee may change anytime as per Vernunt’s sole business decision.',
      '• Change Notification Channel: Registered Host Email ID and/or registered Mobile Number (SMS).',
      '• Payout Settlement Window: Typically T+3 to T+7 business days post verified event/session completion (subject to KYC & zero active disputes).',
      '• Host-Initiated Cancellation Refund Turnaround: 100% refund to attendee within 48 hours.',
      '• Reschedule Minimum Notice: At least 48 hours prior to scheduled start time.',
      '• Agreement Copy Delivery: Executed PDF copy automatically emailed to Host’s registered sign-up email ID upon sign-up completion.'
    ]
  }
];
