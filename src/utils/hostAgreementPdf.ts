import { jsPDF } from 'jspdf';
import {
  HOST_AGREEMENT_APPLICABLE_ACTS,
  HOST_AGREEMENT_EFFECTIVE_DATE,
  HOST_AGREEMENT_SECTIONS,
  HOST_AGREEMENT_VERSION,
  HOST_COACHING_FIRST_MONTH_FEE_PERCENT,
  HOST_PLATFORM_FEE_GST_PERCENT,
  HOST_PLATFORM_FEE_PERCENT,
  type HostAgreementData,
} from '../data/hostAgreement.ts';

export function buildHostAgreementData(params: {
  hostName: string;
  organizationName?: string;
  entityType?: string;
  category?: string;
  email: string;
  phone?: string;
  address?: string;
  taxOrRegNumber?: string;
  acceptedAt?: string;
  agreementId?: string;
  acceptanceHash?: string;
}): HostAgreementData {
  const acceptedAt = params.acceptedAt || new Date().toISOString();
  const suffix = Math.floor(100000 + Math.random() * 900000);
  const agreementId = params.agreementId || `VRN-HOST-AGR-${new Date().getFullYear()}-${suffix}`;
  const acceptanceHash =
    params.acceptanceHash ||
    `VRN-HOST-SIG-${Math.random().toString(36).substring(2, 10).toUpperCase()}-${Date.now().toString().slice(-6)}`;

  return {
    agreementId,
    hostName: (params.hostName || 'Authorized Host Signatory').trim(),
    organizationName: (params.organizationName || params.hostName || 'Independent Event Host').trim(),
    entityType: params.entityType || 'Individual',
    category: (params.category || 'Events, Activities & Classes').trim(),
    email: (params.email || '').trim().toLowerCase(),
    phone: (params.phone || '').trim(),
    address: (params.address || '').trim() || undefined,
    taxOrRegNumber: (params.taxOrRegNumber || '').trim() || undefined,
    feePercent: HOST_PLATFORM_FEE_PERCENT,
    feeTerms: `Events/Activities/Sports Courts: Flat ${HOST_PLATFORM_FEE_PERCENT}% + ${HOST_PLATFORM_FEE_GST_PERCENT}% GST (11.8% effective). Coaching Classes & Recurring Academies: ${HOST_COACHING_FIRST_MONTH_FEE_PERCENT}% on FIRST MONTH'S FEES + ${HOST_PLATFORM_FEE_GST_PERCENT}% GST (11.8% of Month 1 fee; 0% Month 2+ unless notified). Statutory deductions where applicable: GST TCS 0.5% (§ 52), Income-tax TDS 0.1% (§ 194-O / § 393(1); 5% penal rate under § 206AA if PAN is missing). Vernunt may change fees anytime via Email or SMS notice.`,
    acceptedAt,
    acceptanceHash,
    version: HOST_AGREEMENT_VERSION,
  };
}

/**
 * Generates a full multi-page printable PDF containing every clause of the
 * Vernunt Events, Activities & Classes Host Master Agreement and Schedule A/B.
 */
export async function generateHostAgreementPdfDoc(data: HostAgreementData): Promise<jsPDF> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  let y = 18;

  const drawPageHeader = () => {
    doc.setFillColor(15, 23, 42); // slate-900
    doc.rect(0, 0, pageWidth, 12, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(251, 191, 36); // amber-400
    doc.text('VERNUNT VENTURES LLP  •  EVENTS, ACTIVITIES & CLASSES HOST MASTER AGREEMENT', marginX, 7.6);
    doc.setTextColor(226, 232, 240);
    doc.text(`Ref: ${data.agreementId}`, pageWidth - marginX, 7.6, { align: 'right' });
  };

  const addPageWithHeader = () => {
    doc.addPage();
    drawPageHeader();
    y = 20;
  };

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - 16) {
      addPageWithHeader();
    }
  };

  const writeWrapped = (
    text: string,
    opts?: { size?: number; bold?: boolean; color?: [number, number, number]; indent?: number; lineHeight?: number }
  ) => {
    const size = opts?.size ?? 8.2;
    const lineHeight = opts?.lineHeight ?? 3.8;
    const indent = opts?.indent ?? 0;
    doc.setFont('helvetica', opts?.bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    const [r, g, b] = opts?.color ?? [30, 41, 59];
    doc.setTextColor(r, g, b);

    const lines: string[] = doc.splitTextToSize(text, contentWidth - indent);
    for (const line of lines) {
      ensureSpace(lineHeight + 1.5);
      doc.text(line, marginX + indent, y);
      y += lineHeight;
    }
  };

  // ==================== COVER / PAGE 1 TOP BANNER ====================
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 38, 'F');
  doc.setFillColor(245, 158, 11); // amber-500 accent bar
  doc.rect(0, 38, pageWidth, 1.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(251, 191, 36);
  doc.text('VERNUNT VENTURES LLP  •  EXECUTED ELECTRONIC AGREEMENT COPY', marginX, 11);

  doc.setFontSize(14.5);
  doc.setTextColor(255, 255, 255);
  doc.text('Events, Activities & Classes Host Master Agreement', marginX, 20.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Version: ${data.version}   |   Effective Date: ${HOST_AGREEMENT_EFFECTIVE_DATE}   |   Executed under IT Act, 2000 § 10A`,
    marginX,
    27.5
  );
  doc.text(
    `Agreement ID: ${data.agreementId}   |   Acceptance Hash: ${data.acceptanceHash}`,
    marginX,
    33
  );

  y = 46;

  // ==================== HOST DETAILS CARD ====================
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(marginX, y, contentWidth, 30, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text('PARTY B — REGISTERED HOST / ORGANIZER DETAILS', marginX + 4, y + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  const colRight = marginX + contentWidth / 2 + 2;
  doc.text(`Host / Signatory: ${data.hostName}`, marginX + 4, y + 12);
  doc.text(`Entity / Org: ${data.organizationName}`, colRight, y + 12);
  doc.text(`Entity Type: ${data.entityType}`, marginX + 4, y + 17.5);
  doc.text(`Category: ${data.category}`, colRight, y + 17.5);
  doc.text(`Email ID: ${data.email}`, marginX + 4, y + 23);
  doc.text(`Mobile: ${data.phone || 'Verified via OTP'}`, colRight, y + 23);
  if (data.taxOrRegNumber || data.address) {
    doc.setFontSize(7.2);
    const meta = [
      data.taxOrRegNumber ? `GST/PAN/Reg: ${data.taxOrRegNumber}` : '',
      data.address ? `Address: ${data.address.slice(0, 75)}` : '',
    ]
      .filter(Boolean)
      .join('   |   ');
    doc.text(meta, marginX + 4, y + 27.5);
  }
  y += 35;

  // ==================== COMMERCIAL FEE HIGHLIGHT BOX ====================
  doc.setFillColor(255, 251, 235);
  doc.setDrawColor(245, 158, 11);
  doc.roundedRect(marginX, y, contentWidth, 27, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.3);
  doc.setTextColor(146, 64, 14);
  doc.text(
    `COMMERCIAL FEES: FLAT ${data.feePercent}% + ${HOST_PLATFORM_FEE_GST_PERCENT}% GST  |  COACHING: ${HOST_COACHING_FIRST_MONTH_FEE_PERCENT}% ON 1ST MONTH FEES`,
    marginX + 4,
    y + 5.6
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.3);
  doc.setTextColor(120, 53, 15);
  const feeLines = doc.splitTextToSize(
    `Events, Activities & Sports Courts: Flat ${data.feePercent}% + ${HOST_PLATFORM_FEE_GST_PERCENT}% GST (= 11.8% effective; on Rs.100: Rs.10.00 fee + Rs.1.80 GST = Rs.11.80). Coaching Classes & Recurring Academies: ${HOST_COACHING_FIRST_MONTH_FEE_PERCENT}% on FIRST MONTH'S FEES + ${HOST_PLATFORM_FEE_GST_PERCENT}% GST (= 11.8% of Month 1; on Rs.1,000: Rs.100.00 + Rs.18.00 = Rs.118.00; Month 2+ = 0% unless notified). Statutory deductions: GST TCS 0.5% (Sec 52, GST-registered hosts only) & Income-tax TDS 0.1% (Sec 194-O / Sec 393(1); 5% penalty under Sec 206AA if PAN is missing). Fees revisable anytime via Email (${data.email}) or SMS. See final page for Quick Overview of Charges.`,
    contentWidth - 8
  );
  doc.text(feeLines, marginX + 4, y + 10.2);
  y += 32;

  // ==================== ALL 18 LEGAL ARTICLES ====================
  for (const section of HOST_AGREEMENT_SECTIONS) {
    ensureSpace(16);
    doc.setFillColor(241, 245, 249);
    doc.rect(marginX, y - 3.6, contentWidth, 6.2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(15, 23, 42);
    doc.text(`ARTICLE ${section.number}: ${section.title.toUpperCase()}`, marginX + 2, y + 0.6);
    y += 5;

    if (section.statutes.length > 0) {
      writeWrapped(`Applicable Statutes / Frameworks: ${section.statutes.join(' • ')}`, {
        size: 7,
        bold: true,
        color: [79, 70, 229],
        indent: 2,
        lineHeight: 3.2,
      });
      y += 1.2;
    }

    for (const clause of section.clauses) {
      writeWrapped(clause, {
        size: 7.7,
        color: [30, 41, 59],
        indent: 1,
        lineHeight: 3.55,
      });
      y += 1.4;
    }
    y += 2.2;
  }

  // ==================== SCHEDULE A: ALL APPLICABLE ACTS ====================
  ensureSpace(24);
  doc.setFillColor(15, 23, 42);
  doc.rect(marginX, y - 3.6, contentWidth, 7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(251, 191, 36);
  doc.text('SCHEDULE A — COMPREHENSIVE LIST OF APPLICABLE INDIAN ACTS & REGULATIONS', marginX + 2, y + 1);
  y += 6.5;

  for (const entry of HOST_AGREEMENT_APPLICABLE_ACTS) {
    ensureSpace(10);
    writeWrapped(`• ${entry.act}`, { size: 7.8, bold: true, color: [15, 23, 42], indent: 1, lineHeight: 3.4 });
    writeWrapped(entry.relevance, { size: 7.3, color: [71, 85, 105], indent: 4, lineHeight: 3.2 });
    y += 1.2;
  }

  // ==================== ELECTRONIC SIGNATURE & EXECUTION BLOCK ====================
  ensureSpace(46);
  y += 4;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(15, 23, 42);
  doc.roundedRect(marginX, y, contentWidth, 38, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('ELECTRONIC EXECUTION & BINDING ACCEPTANCE RECORD (IT ACT, 2000 § 10A)', marginX + 4, y + 6.5);

  const istTime = (() => {
    try {
      return new Date(data.acceptedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST';
    } catch {
      return data.acceptedAt;
    }
  })();

  const midX = marginX + contentWidth / 2 + 2;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  doc.text('ACCEPTED & DIGITALLY SIGNED BY (HOST):', marginX + 4, y + 13);
  doc.text('FOR & ON BEHALF OF (PLATFORM):', midX, y + 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.7);
  doc.setTextColor(15, 23, 42);
  doc.text(`Name: ${data.hostName}`, marginX + 4, y + 18.2);
  doc.text('Vernunt Ventures LLP', midX, y + 18.2);
  doc.text(`Entity: ${data.organizationName}`, marginX + 4, y + 22.8);
  doc.text('Ground Floor, 7th Main, Narayana Nagar 2nd Block', midX, y + 22.8);
  doc.text(`Email: ${data.email}`, marginX + 4, y + 27.4);
  doc.text('Bengaluru, Karnataka – 560062, India', midX, y + 27.4);
  doc.text(`Timestamp: ${istTime}`, marginX + 4, y + 32);
  doc.text(`Agreement Ref: ${data.agreementId}`, midX, y + 32);
  doc.setFont('courier', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(5, 150, 105);
  doc.text(`Digital Hash: ${data.acceptanceHash}`, marginX + 4, y + 35.8);

  // ==================== FINAL PAGE: QUICK OVERVIEW OF CHARGES TO HOST ====================
  addPageWithHeader();
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(marginX, y, contentWidth, 16, 2, 2, 'F');
  doc.setFillColor(245, 158, 11);
  doc.rect(marginX, y + 14.5, contentWidth, 1.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(251, 191, 36);
  doc.text('QUICK OVERVIEW OF CHARGES, TAXES & PENALTIES TO HOST', marginX + 4, y + 7);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(226, 232, 240);
  doc.text(
    `Summary Reference for ${data.organizationName} (${data.entityType})  •  Agreement Version ${data.version}  •  Ref: ${data.agreementId}`,
    marginX + 4,
    y + 12.2
  );
  y += 21;

  const overviewRows: Array<{ label: string; rate: string; example: string; accent?: [number, number, number] }> = [
    {
      label: 'Events, Workshops, Activities & Sports Court Bookings',
      rate: `Flat ${HOST_PLATFORM_FEE_PERCENT}% + ${HOST_PLATFORM_FEE_GST_PERCENT}% GST (11.8% effective)`,
      example: 'On Rs.100 booking: Rs.10.00 fee + Rs.1.80 GST = Rs.11.80 deducted. Host receives Rs.88.20 (before TCS/TDS if applicable).',
    },
    {
      label: 'Coaching Classes & Recurring Academies',
      rate: `${HOST_COACHING_FIRST_MONTH_FEE_PERCENT}% on 1st Month Fees + ${HOST_PLATFORM_FEE_GST_PERCENT}% GST (11.8% of M1)`,
      example: 'On Rs.1,000 first-month fee: Rs.100.00 fee + Rs.18.00 GST = Rs.118.00 one-time. Month 2+ renewals: 0% Vernunt fee unless notified.',
      accent: [180, 83, 9],
    },
    {
      label: 'GST on Vernunt Platform Fee',
      rate: `${HOST_PLATFORM_FEE_GST_PERCENT}% (9% CGST + 9% SGST / 18% IGST)`,
      example: 'Charged over and above the 10% platform fee. Tax invoice issued by Vernunt Ventures LLP (ITC claimable by GST-registered hosts).',
    },
    {
      label: 'GST TCS (Sec 52, CGST Act, 2017)',
      rate: '0.5% on net taxable supply',
      example: 'Applicable ONLY to GST-registered hosts (0.25% CGST + 0.25% SGST / 0.5% IGST). Filed in GSTR-8; credited to your GST Cash Ledger.',
    },
    {
      label: 'Income-tax TDS (Sec 194-O / Sec 393(1))',
      rate: '0.1% on gross booking value',
      example: 'From Rs.1 for Companies, LLPs & Partnership Firms. Exempt up to Rs.5,00,000/FY for resident Individuals/HUFs with valid PAN.',
    },
    {
      label: 'Penalty Rate — Missing / Invalid PAN (Sec 206AA)',
      rate: '5.0% TDS on gross value',
      example: 'Rs.5.00 per Rs.100 booking (50x higher than 0.1%) if valid, Aadhaar-linked PAN is not furnished.',
      accent: [185, 28, 28],
    },
    {
      label: 'GST Registration Threshold (Notif. 65/2017)',
      rate: 'Below Rs.20 Lakh/FY exempt',
      example: 'Service providers below Rs.20L all-India annual turnover (Rs.10L special-category states) need not register until threshold is crossed.',
    },
    {
      label: 'Tax Non-Compliance Recovery',
      rate: 'Actual interest / penalty / late fee',
      example: 'Any statutory demand levied on Vernunt due to wrong or missing host tax details is recoverable from payouts or payable within 7 days.',
    },
    {
      label: 'Fee Revision & Notice Policy',
      rate: 'Revisable anytime by Vernunt',
      example: `Prospective fee updates will be notified via registered Email (${data.email}) or Mobile SMS before taking effect.`,
    },
    {
      label: 'Payout Settlement & Refund Timelines',
      rate: 'T+3 to T+7 business days',
      example: 'Post verified completion & KYC. Reschedule notice: 48 hrs min. Host cancellation: 100% attendee refund within 48 hrs.',
    },
  ];

  // Table header
  const col1W = 52;
  const col2W = 46;
  const col3W = contentWidth - col1W - col2W;
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(203, 213, 225);
  doc.rect(marginX, y, contentWidth, 7.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(15, 23, 42);
  doc.text('CHARGE / TAX / TERM', marginX + 2.5, y + 5);
  doc.text('EXACT RATE', marginX + col1W + 2.5, y + 5);
  doc.text('HOW IT APPLIES & EXAMPLE', marginX + col1W + col2W + 2.5, y + 5);
  y += 7.5;

  overviewRows.forEach((row, idx) => {
    const labelLines: string[] = doc.splitTextToSize(row.label, col1W - 5);
    const rateLines: string[] = doc.splitTextToSize(row.rate, col2W - 5);
    const exLines: string[] = doc.splitTextToSize(row.example, col3W - 5);
    const maxLines = Math.max(labelLines.length, rateLines.length, exLines.length);
    const rowH = Math.max(11, maxLines * 3.5 + 4);

    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
    } else {
      doc.setFillColor(255, 255, 255);
    }
    doc.setDrawColor(226, 232, 240);
    doc.rect(marginX, y, contentWidth, rowH, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.3);
    doc.setTextColor(row.accent ? row.accent[0] : 15, row.accent ? row.accent[1] : 23, row.accent ? row.accent[2] : 42);
    doc.text(labelLines, marginX + 2.5, y + 4.3);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(row.accent ? row.accent[0] : 146, row.accent ? row.accent[1] : 64, row.accent ? row.accent[2] : 14);
    doc.text(rateLines, marginX + col1W + 2.5, y + 4.3);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.0);
    doc.setTextColor(51, 65, 85);
    doc.text(exLines, marginX + col1W + col2W + 2.5, y + 4.3);

    y += rowH;
  });

  // Entity Type & Quick Worked Example Footer Box
  y += 6;
  doc.setFillColor(255, 251, 235);
  doc.setDrawColor(245, 158, 11);
  doc.roundedRect(marginX, y, contentWidth, 25, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(146, 64, 14);
  doc.text('SIDE-BY-SIDE ILLUSTRATIVE EXAMPLE (HOST PAYOUT BEFORE TCS/TDS)', marginX + 4, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(120, 53, 15);
  doc.text(
    '• Event / Workshop / Court (Rs.100 booking): Gross Rs.100.00  −  Fee Rs.10.00  −  GST (18%) Rs.1.80  =  Rs.88.20 Net',
    marginX + 4,
    y + 11.5
  );
  doc.text(
    '• Coaching Class (Rs.1,000/month): Month 1 Gross Rs.1,000.00  −  Fee Rs.100.00  −  GST Rs.18.00  =  Rs.882.00 Net  |  Month 2+: Rs.0 Vernunt fee',
    marginX + 4,
    y + 16.5
  );
  doc.setFont('helvetica', 'bold');
  doc.text(
    `Registered Legal Entity Type on Record: ${data.entityType}  (exact legal constitution governs TDS/GST rules)`,
    marginX + 4,
    y + 21.8
  );

  // ==================== FOOTERS WITH PAGE X OF Y ====================
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.line(marginX, pageHeight - 10.5, pageWidth - marginX, pageHeight - 10.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Vernunt Ventures LLP  •  Host Agreement (${data.version})  •  Ref: ${data.agreementId}  •  support@vernunt.com`,
      marginX,
      pageHeight - 6.2
    );
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - marginX, pageHeight - 6.2, { align: 'right' });
  }

  return doc;
}

export async function downloadHostAgreementPdf(data: HostAgreementData): Promise<void> {
  const doc = await generateHostAgreementPdfDoc(data);
  const safeName = (data.organizationName || data.hostName || 'Host').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40);
  doc.save(`Vernunt_Host_Agreement_${safeName}_${data.agreementId}.pdf`);
}

export async function sendHostAgreementEmail(
  data: HostAgreementData,
  pdfBase64: string
): Promise<{ success: boolean; logId?: string; message?: string; error?: string }> {
  try {
    const resp = await fetch('/api/send-host-agreement-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        toEmail: data.email,
        hostName: data.hostName,
        organizationName: data.organizationName,
        entityType: data.entityType,
        category: data.category,
        phone: data.phone,
        agreementId: data.agreementId,
        version: data.version,
        feePercent: data.feePercent,
        acceptedAt: data.acceptedAt,
        acceptanceHash: data.acceptanceHash,
        pdfBase64,
      }),
    });
    const resData = await resp.json().catch(() => ({}));
    if (!resp.ok || !resData?.success) {
      return {
        success: false,
        error: resData?.error || 'Could not email agreement copy.',
      };
    }
    return {
      success: true,
      logId: resData.logId,
      message: resData.message || `Agreement PDF copy emailed to ${data.email}.`,
    };
  } catch (err: any) {
    console.warn('[HostAgreementPdf] Email dispatch warning:', err);
    return {
      success: false,
      error: err?.message || 'Network error while emailing agreement PDF.',
    };
  }
}

/**
 * Generates the signed PDF in-browser and dispatches it via backend SMTP
 * as a real PDF attachment to the Host's sign-up email ID.
 */
export async function generateAndEmailHostAgreement(
  data: HostAgreementData
): Promise<{ success: boolean; logId?: string; message?: string; error?: string }> {
  if (!data.email || !data.email.includes('@')) {
    return { success: false, error: 'Host email address is missing.' };
  }
  const doc = await generateHostAgreementPdfDoc(data);
  const pdfBase64 = doc.output('datauristring');
  return sendHostAgreementEmail(data, pdfBase64);
}
