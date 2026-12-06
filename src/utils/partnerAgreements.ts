import { jsPDF } from 'jspdf';
import {
  CorporateOnboardingPayload,
  CrecheOnboardingPayload,
  PartnerApplication,
  formatInrOrPending,
} from '../types/partnerOnboarding.ts';

export function formatDisplayDate(isoOrDate?: string): string {
  const date = isoOrDate ? new Date(isoOrDate) : new Date();
  if (Number.isNaN(date.getTime())) return new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' });
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

export function generateCrecheMasterAgreementText(
  data: CrecheOnboardingPayload,
  effectiveDate?: string,
  signedBy?: string,
  signedAtIso?: string
): string {
  const effDate = formatDisplayDate(effectiveDate);
  const distNum = Number(data.distanceMeters);
  const within500m = Number.isFinite(distNum) && distNum > 0 && distNum <= 500;
  const standbyClause =
    data.standbyOption === 'OPTION_B_NOMINAL_RETAINER'
      ? `Option B — Nominal Standby Retainer Model: Vernunt shall maintain a dedicated priority standby seat allocation at the Partner Facility against a mutually confirmed Nominal Monthly Standby Retainer of ${formatInrOrPending(data.standbyRetainerAmount)} per month. Partner guarantees immediate 48-hour onboarding readiness for Vernunt corporate-referred children.`
      : `Option A — Zero-Retainer Priority Model: Partner agrees to provide priority seat allocation and onboarding readiness for Vernunt corporate-referred children with zero fixed monthly standby retainer payable by Vernunt. Payouts accrue solely upon verified active child enrollment, half-day usage, or drop-in bookings.`;

  const gstClause = data.gstRegistered
    ? `Partner confirms it is registered under the Goods and Services Tax (GST) Act with GSTIN ${data.gstin.toUpperCase()} and Entity PAN ${data.panNumber.toUpperCase()}. Partner shall raise compliant GST tax invoices quoting Vernunt's billing details. Applicable Tax Deduction at Source (TDS) under the Income Tax Act, 1961 (Section 194C / 194J as applicable) shall be deducted by Vernunt and deposited against Partner's PAN.`
    : `Partner declares that it is currently unregistered under GST and holds valid Entity PAN ${data.panNumber.toUpperCase()}. Partner shall raise compliant commercial invoices / bills of supply without GST and immediately notify Vernunt in writing upon crossing the statutory GST registration threshold. Applicable TDS under the Income Tax Act, 1961 shall be deducted and deposited against Partner's PAN.`;

  return [
    `MASTER PARTNER CRÈCHE & DAYCARE SERVICE AGREEMENT`,
    `====================================================================`,
    `Effective Date: ${effDate}`,
    `Execution Venue: Bengaluru, Karnataka, India`,
    ``,
    `THIS MASTER PARTNER CRÈCHE & DAYCARE SERVICE AGREEMENT ("Agreement") is entered into on ${effDate} BY AND BETWEEN:`,
    ``,
    `1. VERNUNT ("Vernunt" / "Platform"), operating app.vernunt.com, a Bengaluru-based corporate childcare compliance, statutory crèche network, and verified daycare facilitation platform; AND`,
    ``,
    `2. ${data.legalEntityName.trim()} (operating under the brand name "${data.brandName.trim()}"), represented by its Authorized Signatory ${data.signatoryName.trim()}, ${data.signatoryDesignation.trim()} (Email: ${data.signatoryEmail.trim()} | Mobile: ${data.signatoryMobile.trim()}), having its childcare facility located at:`,
    `   ${data.facilityAddress.trim()}, Bengaluru, Karnataka - ${data.pinCode.trim()} ("Partner Crèche" / "Service Provider").`,
    ``,
    `--------------------------------------------------------------------`,
    `1. SCOPE OF SERVICES & FACILITY SPECIFICATIONS`,
    `--------------------------------------------------------------------`,
    `1.1 Partner Crèche operates a licensed early childhood care and daycare center serving children aged ${data.ageGroupAccepted.trim()} during standard operating hours of ${data.operatingHours.trim()}.`,
    `1.2 Partner Crèche appoints Vernunt to list, verify, market, and allocate seats at the Facility to corporate employers, HR teams, and parent families across Bengaluru through the Vernunt Babysitting & Daycare Network and Corporate Childcare Portal.`,
    ``,
    `--------------------------------------------------------------------`,
    `2. 500-METER NEAR-OFFICE STATUTORY HUB COMPLIANCE`,
    `--------------------------------------------------------------------`,
    `2.1 Partner Crèche declares that its Facility is situated approximately ${data.distanceMeters || '—'} meters from the nearest corporate tech park hub(s): ${data.nearestTechParks.trim()}.`,
    within500m
      ? `2.2 STATUTORY 500M QUALIFICATION CONFIRMED: Because the Facility lies within 500 meters of the declared corporate tech park(s), Partner Crèche qualifies for designation as a "Verified Vernunt Statutory Partner Hub" under the Maternity Benefit (Amendment) Act, 2017 and the Karnataka Maternity Benefit (Amendment) Rules, enabling corporate employers within 500m to fulfill statutory crèche proximity mandates.`
      : `2.2 NETWORK PORTABILITY HUB DESIGNATION: While located beyond the 500m proximity radius (${data.distanceMeters}m), Partner Crèche qualifies as an accredited Bengaluru Residential & Portability Network Hub under Vernunt's Corporate Childcare Portability Program.`,
    `2.3 Partner Crèche consents to scheduled and unannounced statutory compliance inspections by Vernunt and/or designated Corporate HR Auditors upon reasonable notice.`,
    ``,
    `--------------------------------------------------------------------`,
    `3. STANDBY SEAT GUARANTEE & ALLOCATION MODEL`,
    `--------------------------------------------------------------------`,
    `3.1 Selected Model: ${standbyClause}`,
    `3.2 Partner Crèche shall maintain real-time seat availability updates and honor confirmed bookings routed via Vernunt without discriminatory waitlisting or surcharge.`,
    ``,
    `--------------------------------------------------------------------`,
    `4. 12-MONTH FIXED COMMERCIAL RATE LOCK-IN`,
    `--------------------------------------------------------------------`,
    `4.1 All commercial payout rates set out in Schedule A (as submitted by Partner and confirmed by Vernunt Admin prior to final activation) shall remain strictly fixed and locked for an initial period of twelve (12) consecutive months from the Effective Date ("Lock-In Period").`,
    `4.2 Partner Crèche shall not impose hidden admission fees, registration surcharges, security deposits, or unapproved mid-term tariff revisions on Vernunt or Vernunt-referred corporate families during the Lock-In Period.`,
    `4.3 Any rate revision post the initial 12-month Lock-In Period requires at least sixty (60) days prior written notice and mutual written addendum executed by both Parties.`,
    ``,
    `--------------------------------------------------------------------`,
    `5. INVOICING, GST, TDS & PAYOUT SETTLEMENT`,
    `--------------------------------------------------------------------`,
    `5.1 ${gstClause}`,
    `5.2 Verified monthly child attendance and drop-in session logs reconciled through Vernunt shall be settled via NEFT/IMPS/RTGS to the Partner's verified bank account specified in Schedule A within ten (10) business days of monthly invoice validation.`,
    ``,
    `--------------------------------------------------------------------`,
    `6. CHILD SAFETY, ECCE REGISTRATION, POLICE VERIFICATION & CCTV`,
    `--------------------------------------------------------------------`,
    `6.1 Partner Crèche warrants that it maintains active Municipal / ECCE / Women & Child Development Department registration, hygienic food & sanitation standards, pediatric first-aid readiness, and fire safety compliance at all times.`,
    `6.2 100% of teachers, caregivers, nannies, housekeeping personnel, and security staff deployed on premises must hold valid Police Verification certificates prior to child contact.`,
    `6.3 Continuous high-definition CCTV surveillance covering all child activity zones, entrances, corridors, and common areas (with minimum 30-day rolling backup) must remain operational during all operating hours.`,
    `6.4 Any safety incident, medical emergency, or regulatory notice must be escalated to Vernunt within two (2) hours of occurrence.`,
    ``,
    `--------------------------------------------------------------------`,
    `7. 24-MONTH NON-CIRCUMVENTION & LIQUIDATED DAMAGES`,
    `--------------------------------------------------------------------`,
    `7.1 During the term of this Agreement and for a strict period of twenty-four (24) months following termination or expiration, Partner Crèche shall not directly or indirectly solicit, onboard, invoice, or contract with any Corporate Client, HR Department, or Parent Family introduced via Vernunt outside the Vernunt Platform.`,
    `7.2 In the event of proven breach of this Non-Circumvention covenant, Partner Crèche agrees to pay Vernunt pre-estimated Liquidated Damages equal to twelve (12) months of the full monthly child payout value per circumvented child enrollment (or INR 2,50,000 per circumvented Corporate Client, whichever is higher), without prejudice to injunctive relief and immediate delisting.`,
    ``,
    `--------------------------------------------------------------------`,
    `8. TERM, TERMINATION & GOVERNING LAW`,
    `--------------------------------------------------------------------`,
    `8.1 This Agreement remains valid for an initial term of twelve (12) months and renews automatically for successive 12-month periods unless terminated by either Party with sixty (60) days written notice. Vernunt may suspend or terminate immediately upon any material breach of child safety, licensing, or non-circumvention obligations.`,
    `8.2 This Agreement is governed by the laws of India, with exclusive jurisdiction vested in the competent courts of Bengaluru, Karnataka.`,
    ``,
    `====================================================================`,
    `SCHEDULE A — COMMERCIAL RATE CARD & VERIFIED BANK DETAILS`,
    `====================================================================`,
    `Legal Entity Name       : ${data.legalEntityName.trim()}`,
    `Brand Name              : ${data.brandName.trim()}`,
    `Entity PAN              : ${data.panNumber.toUpperCase()}`,
    `GST Status / GSTIN      : ${data.gstRegistered ? `Registered (${data.gstin.toUpperCase()})` : 'Unregistered'}`,
    `--------------------------------------------------------------------`,
    `Monthly Payout / Child  : ${formatInrOrPending(data.monthlyPayoutRate)}`,
    `Half-Day Payout Rate    : ${formatInrOrPending(data.halfDayRate)}`,
    `Drop-In Session Rate    : ${formatInrOrPending(data.dropInRate)}`,
    `Standby Model           : ${data.standbyOption === 'OPTION_B_NOMINAL_RETAINER' ? `Option B — Nominal Retainer (${formatInrOrPending(data.standbyRetainerAmount)} / month)` : 'Option A — Zero-Retainer Priority Model (INR 0)'}`,
    `--------------------------------------------------------------------`,
    `Bank Account Holder     : ${data.bankAccountHolderName.trim()}`,
    `Bank Name & Branch      : ${data.bankNameAndBranch.trim()}`,
    `Bank Account Number     : ${data.bankAccountNumber.trim()}`,
    `IFSC Code               : ${data.ifscCode.toUpperCase()}`,
    ``,
    `--------------------------------------------------------------------`,
    `ELECTRONIC EXECUTION & BINDING ACCEPTANCE`,
    `--------------------------------------------------------------------`,
    signedBy
      ? `Digitally Signed By     : ${signedBy} (${data.signatoryDesignation.trim()})`
      : `Authorized Signatory    : ${data.signatoryName.trim()} (${data.signatoryDesignation.trim()})`,
    signedAtIso
      ? `Execution Timestamp     : ${new Date(signedAtIso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`
      : `Execution Status        : Pending Digital Signature & Admin Approval`,
    `Note: Electronic acceptance under the Information Technology Act, 2000 constitutes a legally binding contract subject to Vernunt Admin verification and counter-activation.`,
  ].join('\n');
}

export function generateCorporateMsaText(
  data: CorporateOnboardingPayload,
  effectiveDate?: string,
  signedBy?: string,
  signedAtIso?: string
): string {
  const effDate = formatDisplayDate(effectiveDate);
  const headcount = Number(data.totalEmployeeHeadcount) || 0;
  const seats = Number(data.estimatedActiveChildren) || 0;
  const seatFee = Number(data.monthlySeatFee);
  const saasFee = Number(data.saasComplianceRetainer);
  const estTotal =
    Number.isFinite(seatFee) && seatFee > 0 && seats > 0
      ? seatFee * seats + (Number.isFinite(saasFee) && saasFee > 0 ? saasFee : 0)
      : null;

  return [
    `CORPORATE CHILDCARE & STATUTORY CRÈCHE MASTER SERVICE AGREEMENT (MSA)`,
    `====================================================================`,
    `Effective Date: ${effDate}`,
    `Execution Venue: Bengaluru, Karnataka, India`,
    ``,
    `THIS CORPORATE CHILDCARE & STATUTORY CRÈCHE MASTER SERVICE AGREEMENT ("MSA") is executed on ${effDate} BY AND BETWEEN:`,
    ``,
    `1. VERNUNT ("Vernunt" / "Service Provider"), operator of app.vernunt.com, a Bengaluru-based corporate childcare network, statutory crèche compliance platform, and childcare credit administration provider; AND`,
    ``,
    `2. ${data.companyLegalName.trim()} (brand name "${data.brandName.trim()}"), holding Corporate GSTIN ${data.gstin.toUpperCase()} and Company PAN ${data.panNumber.toUpperCase()}, having its primary Bengaluru office at:`,
    `   ${data.officeAddress.trim()}${data.officePinCode ? `, Bengaluru - ${data.officePinCode.trim()}` : ''}`,
    `   and Billing Address at: ${data.billingAddress.trim()},`,
    `   represented by ${data.pocName.trim()}, ${data.pocDesignation.trim()} (Work Email: ${data.pocEmail.trim()} | Phone: ${data.pocPhone.trim()}) ("Corporate Client").`,
    ``,
    `--------------------------------------------------------------------`,
    `1. STATUTORY CONTEXT & WORKFORCE COVERAGE`,
    `--------------------------------------------------------------------`,
    `1.1 Corporate Client declares a total Bengaluru office headcount of ${headcount} employees${headcount >= 50 ? ' (exceeding the 50-employee statutory threshold under Section 11A of the Maternity Benefit (Amendment) Act, 2017 and Karnataka Maternity Benefit Rules, 2019)' : ''}.`,
    `1.2 Corporate Client engages Vernunt under the "${data.planName}" program with an initial allocation of ${seats} estimated active children / monthly employee credit seats.`,
    ``,
    `--------------------------------------------------------------------`,
    `2. STATUTORY 500M CRÈCHE & BENGALURU NETWORK PORTABILITY CLAUSE`,
    `--------------------------------------------------------------------`,
    `2.1 500-METER NEAR-OFFICE STATUTORY HUB GUARANTEE: Vernunt guarantees availability and contractual assignment of at least one (1) verified, ECCE / Women & Child Development compliant partner crèche located within five hundred (500) meters of Corporate Client's primary Bengaluru office address, strictly satisfying proximity, safety, CCTV, and statutory inspection standards under the Karnataka Maternity Benefit Rules.`,
    `2.2 VOLUNTARY EMPLOYEE NETWORK PORTABILITY: In addition to the designated 500m statutory office hub, Corporate Client's eligible employees may voluntarily exercise portability to redeem non-encashable monthly Vernunt childcare credits at any verified Vernunt partner daycare or playhome situated near their residence anywhere across the Bengaluru Vernunt Network.`,
    `2.3 Non-Encashable Benefit Governance: Employee childcare credits are strictly non-transferable and non-encashable, usable solely for verified childcare, monthly crèche, half-day, or drop-in care bookings through Vernunt.`,
    ``,
    `--------------------------------------------------------------------`,
    `3. COMMERCIAL SCHEDULE — SEAT FEES & SAAS COMPLIANCE RETAINER`,
    `--------------------------------------------------------------------`,
    `Selected Plan                 : ${data.planName}`,
    `Initial Active Seats / Credits: ${seats} child credit seat(s) / month`,
    `Monthly Seat Fee (per Child)  : ${formatInrOrPending(data.monthlySeatFee)}`,
    `Corporate SaaS & Compliance   : ${formatInrOrPending(data.saasComplianceRetainer)} / month`,
    `Estimated Monthly Billing     : ${estTotal !== null ? `₹${estTotal.toLocaleString('en-IN')} + applicable GST` : 'To be confirmed by Vernunt Admin prior to activation'}`,
    ``,
    `3.1 Any blank or indicative commercial rate fields above shall be finalized and confirmed in writing by Vernunt Admin during onboarding approval prior to invoicing.`,
    ``,
    `--------------------------------------------------------------------`,
    `4. DIRECT B2B GST INVOICING, TAX DEDUCTION & COMPLIANCE DELIVERABLES`,
    `--------------------------------------------------------------------`,
    `4.1 Direct B2B GST Invoicing: Vernunt shall raise consolidated monthly B2B Tax Invoices directly to ${data.companyLegalName.trim()} quoting Corporate GSTIN ${data.gstin.toUpperCase()} and applicable HSN/SAC codes, enabling Corporate Client to claim eligible business expense deductions and GST Input Tax Credit (ITC) in accordance with prevailing Indian tax laws.`,
    `4.2 Corporate Tax Deduction Documentation: Vernunt shall provide structured monthly utilization statements, verified partner facility rosters, and statutory expenditure summaries supporting Corporate Client's finance & tax audits.`,
    `4.3 Monthly Compliance Audit Certificate Deliverables: Upon activation and on a recurring monthly basis, Vernunt shall issue a digital "500m Statutory Crèche Compliance Certificate" documenting the assigned ECCE-compliant crèche hub within 500m, CCTV & police verification status, and active employee childcare access logs for Labour Department inspection readiness.`,
    `4.4 Payment Terms: Corporate Client shall settle monthly invoices within fifteen (15) calendar days of invoice date, net of applicable TDS under the Income Tax Act, 1961.`,
    ``,
    `--------------------------------------------------------------------`,
    `5. SAFETY STANDARDS, DATA PRIVACY & CONFIDENTIALITY`,
    `--------------------------------------------------------------------`,
    `5.1 Vernunt warrants that every partner crèche available to Corporate Client employees undergoes verification of Municipal/ECCE registration, staff police verification declarations, and operational CCTV safety standards.`,
    `5.2 Both Parties shall maintain strict confidentiality of employee personal data, child records, pricing terms, and compliance documentation in compliance with the Digital Personal Data Protection (DPDP) Act, 2023.`,
    ``,
    `--------------------------------------------------------------------`,
    `6. TERM, RENEWAL, TERMINATION & GOVERNING LAW`,
    `--------------------------------------------------------------------`,
    `6.1 This MSA commences on the Effective Date for an initial term of twelve (12) months and renews automatically for successive 12-month terms unless either Party issues sixty (60) days prior written notice of non-renewal.`,
    `6.2 This MSA is governed by the laws of India and subject to the exclusive jurisdiction of the courts of Bengaluru, Karnataka.`,
    ``,
    `--------------------------------------------------------------------`,
    `ELECTRONIC EXECUTION & CORPORATE ACCEPTANCE`,
    `--------------------------------------------------------------------`,
    signedBy
      ? `Digitally Signed By     : ${signedBy} (${data.pocDesignation.trim()})`
      : `Authorized Corporate POC: ${data.pocName.trim()} (${data.pocDesignation.trim()})`,
    signedAtIso
      ? `Execution Timestamp     : ${new Date(signedAtIso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`
      : `Execution Status        : Pending Digital Signature & Admin Approval`,
    `Note: Electronic execution under the Information Technology Act, 2000 constitutes binding corporate acceptance subject to Vernunt Admin review and activation.`,
  ].join('\n');
}

export function downloadAgreementPdf(
  title: string,
  agreementText: string,
  fileName: string,
  auditMeta?: {
    applicationId?: string;
    signedBy?: string;
    signedAt?: string;
    clientIp?: string;
    statusLabel?: string;
  }
): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 48;
  const maxWidth = pageWidth - marginX * 2;

  // Institutional header on page 1
  doc.setFillColor(29, 78, 216); // blue-700
  doc.rect(0, 0, pageWidth, 64, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('VERNUNT — B2B PARTNER & CORPORATE COMPLIANCE', marginX, 28);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(title, marginX, 46);

  let y = 88;
  doc.setTextColor(15, 23, 42);

  if (auditMeta?.applicationId || auditMeta?.signedBy) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(marginX, y - 10, maxWidth, 44, 4, 4, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(
      `Ref ID: ${auditMeta.applicationId || 'DRAFT'}   |   Status: ${auditMeta.statusLabel || 'Draft Preview'}`,
      marginX + 10,
      y + 6
    );
    doc.setFont('helvetica', 'normal');
    doc.text(
      `Signatory: ${auditMeta.signedBy || 'Pending'}   |   Timestamp: ${auditMeta.signedAt ? new Date(auditMeta.signedAt).toLocaleString('en-IN') : 'Draft'}   |   IP: ${auditMeta.clientIp || 'Recorded on submit'}`,
      marginX + 10,
      y + 22
    );
    y += 54;
  }

  const lines = agreementText.split('\n');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    const isMajorDivider = trimmed.startsWith('====') || trimmed.startsWith('----');
    const isSectionHeader =
      /^[0-9]+\.\s+[A-Z]/.test(trimmed) ||
      trimmed.startsWith('SCHEDULE A') ||
      trimmed.startsWith('MASTER PARTNER') ||
      trimmed.startsWith('CORPORATE CHILDCARE') ||
      trimmed.startsWith('ELECTRONIC EXECUTION');

    if (isMajorDivider) {
      if (y > pageHeight - 60) {
        doc.addPage();
        y = 52;
      }
      doc.setDrawColor(226, 232, 240);
      doc.line(marginX, y - 3, pageWidth - marginX, y - 3);
      y += 8;
      continue;
    }

    if (!trimmed) {
      y += 6;
      continue;
    }

    doc.setFont('helvetica', isSectionHeader ? 'bold' : 'normal');
    doc.setFontSize(isSectionHeader ? 10 : 9.2);
    doc.setTextColor(isSectionHeader ? 15 : 30, isSectionHeader ? 23 : 41, isSectionHeader ? 42 : 59);

    const wrapped = doc.splitTextToSize(rawLine, maxWidth);
    for (const chunk of wrapped) {
      if (y > pageHeight - 54) {
        doc.addPage();
        y = 52;
      }
      doc.text(chunk, marginX, y);
      y += 13.5;
    }
  }

  // Footer with page numbers
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.line(marginX, pageHeight - 36, pageWidth - marginX, pageHeight - 36);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text('Vernunt (app.vernunt.com) — Confidential B2B Legal Document', marginX, pageHeight - 22);
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - marginX - 50, pageHeight - 22);
  }

  doc.save(fileName);
}

export function downloadStatutoryComplianceCertificatePdf(app: PartnerApplication): void {
  const corp = app.corporateData;
  const act = app.corporateActivation;
  if (!corp || !act) return;

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 44;
  const contentWidth = pageWidth - margin * 2;

  // Outer institutional border
  doc.setDrawColor(29, 78, 216);
  doc.setLineWidth(2);
  doc.rect(24, 24, pageWidth - 48, pageHeight - 48);
  doc.setDrawColor(191, 219, 254);
  doc.setLineWidth(0.75);
  doc.rect(30, 30, pageWidth - 60, pageHeight - 60);

  // Header band
  doc.setFillColor(15, 23, 42);
  doc.rect(30, 30, pageWidth - 60, 86, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('VERNUNT CORPORATE CHILDCARE COMPLIANCE AUTHORITY', margin, 60);
  doc.setFontSize(17);
  doc.text('500m Statutory Crèche Compliance Certificate', margin, 86);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(191, 219, 254);
  doc.text('Issued pursuant to Section 11A, Maternity Benefit (Amendment) Act, 2017 & Karnataka Maternity Benefit Rules', margin, 104);

  let y = 148;
  // Certificate metadata bar
  doc.setFillColor(239, 246, 255);
  doc.setDrawColor(191, 219, 254);
  doc.roundedRect(margin, y, contentWidth, 48, 4, 4, 'FD');
  doc.setTextColor(30, 58, 138);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(`Certificate Number: ${act.complianceCertificateNumber}`, margin + 14, y + 19);
  doc.text(`Portal Account ID: ${act.corporatePortalCode}`, margin + 14, y + 36);
  doc.text(`Issue Date: ${formatDisplayDate(act.activatedAt)}`, pageWidth - margin - 180, y + 19);
  doc.text(`Status: ACTIVE & VERIFIED`, pageWidth - margin - 180, y + 36);

  y += 76;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  const intro = doc.splitTextToSize(
    `This is to certify that ${corp.companyLegalName} (operating as "${corp.brandName}") has executed a binding Corporate Childcare & Statutory Crèche Master Service Agreement with Vernunt and maintains active, verified statutory crèche coverage for its Bengaluru workforce.`,
    contentWidth
  );
  doc.text(intro, margin, y);
  y += intro.length * 15 + 18;

  // Employer Details Table
  const drawRow = (label: string, value: string, yPos: number) => {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.rect(margin, yPos, 175, 28, 'FD');
    doc.setFillColor(255, 255, 255);
    doc.rect(margin + 175, yPos, contentWidth - 175, 28, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(label, margin + 10, yPos + 17);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    const valLines = doc.splitTextToSize(value, contentWidth - 195);
    doc.text(valLines[0] || '', margin + 185, yPos + 17);
    return yPos + 28;
  };

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(29, 78, 216);
  doc.text('1. CORPORATE EMPLOYER DETAILS', margin, y);
  y += 12;

  y = drawRow('Company Legal Name', corp.companyLegalName, y);
  y = drawRow('Primary Office (Bengaluru)', `${corp.officeAddress}${corp.officePinCode ? ` - ${corp.officePinCode}` : ''}`, y);
  y = drawRow('Corporate GSTIN / PAN', `${corp.gstin.toUpperCase()}  |  PAN: ${corp.panNumber.toUpperCase()}`, y);
  y = drawRow('Declared Workforce', `${corp.totalEmployeeHeadcount} Employees (${Number(corp.totalEmployeeHeadcount) >= 50 ? 'Statutory Mandate Applicable' : 'Proactive Compliance'})`, y);
  y = drawRow('HR / Compliance POC', `${corp.pocName} (${corp.pocDesignation}) — ${corp.pocEmail}`, y);

  y += 26;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(29, 78, 216);
  doc.text('2. ASSIGNED 500M STATUTORY CRÈCHE HUB & PORTABILITY POOL', margin, y);
  y += 12;

  y = drawRow('Assigned 500m Statutory Hub', act.assigned500mHubName, y);
  y = drawRow('Hub Facility Address', act.assigned500mHubAddress, y);
  y = drawRow('Verified Proximity Distance', `${act.assigned500mHubDistanceMeters} meters (Compliant <= 500m radius)`, y);
  y = drawRow('Initialized Employee Pool', `${act.activeSeats} Active Monthly Credit Seats (+ Bengaluru Network Portability)`, y);
  y = drawRow('Safety & Licensing Audit', 'ECCE/WCD Registered · 100% Police Verified Staff · 24x7 CCTV Active', y);

  y += 30;
  doc.setFillColor(240, 253, 244);
  doc.setDrawColor(187, 247, 208);
  doc.roundedRect(margin, y, contentWidth, 64, 4, 4, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(22, 101, 52);
  doc.text('STATUTORY COMPLIANCE ATTESTATION', margin + 12, y + 18);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  const att = doc.splitTextToSize(
    'Eligible employees of the above Corporate Employer enjoy guaranteed access to the assigned 500m Near-Office Statutory Crèche Hub and voluntary portability to redeem non-encashable monthly childcare credits across Vernunt\'s verified Bengaluru daycare network.',
    contentWidth - 24
  );
  doc.text(att, margin + 12, y + 34);

  // Signature footer
  const footerY = pageHeight - 115;
  doc.setDrawColor(203, 213, 225);
  doc.line(margin, footerY, margin + 190, footerY);
  doc.line(pageWidth - margin - 190, footerY, pageWidth - margin, footerY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('Vernunt Compliance Officer', margin, footerY + 14);
  doc.text('Digitally Verified Record', pageWidth - margin - 190, footerY + 14);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('Vernunt B2B Childcare Network · app.vernunt.com', margin, footerY + 27);
  doc.text(`Ref: ${app.id} · Issued ${formatDisplayDate(act.activatedAt)}`, pageWidth - margin - 190, footerY + 27);

  doc.save(`Vernunt-500m-Compliance-Certificate-${act.complianceCertificateNumber}.pdf`);
}
