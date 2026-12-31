import { jsPDF } from 'jspdf';
import { getSLAForRole, type SLADefinition } from '../data/slaAgreements.ts';

export interface SlaPdfPartyContext {
  name?: string;
  email?: string;
  role?: string;
  acceptedAt?: string;
  entityType?: string;
  version?: string;
}

/**
 * Generates and downloads a printable A4 PDF copy of any Vernunt SLA
 * (Parent, Daycare, Specialist, Creator Ambassador, etc.) entirely client-side
 * so users always retain lifetime access to download their copy anytime.
 */
export async function downloadSlaAgreementPdf(
  slaOrRole: SLADefinition | string,
  party?: SlaPdfPartyContext
): Promise<void> {
  const sla: SLADefinition = typeof slaOrRole === 'string' ? getSLAForRole(slaOrRole) : slaOrRole;
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  let y = 16;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - 16) {
      doc.addPage();
      doc.setFillColor(15, 23, 42);
      doc.rect(0, 0, pageWidth, 12, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(251, 191, 36);
      doc.text('VERNUNT VENTURES LLP  •  LIFETIME AGREEMENT COPY', marginX, 7.6);
      doc.setTextColor(226, 232, 240);
      doc.text(sla.title.slice(0, 48), pageWidth - marginX, 7.6, { align: 'right' });
      y = 20;
    }
  };

  // Cover Header
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 34, 'F');
  doc.setFillColor(245, 158, 11);
  doc.rect(0, 34, pageWidth, 1.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(251, 191, 36);
  doc.text('VERNUNT VENTURES LLP  •  LIFETIME AGREEMENT & SLA COPY', marginX, 10.5);

  doc.setFontSize(14);
  doc.setTextColor(255, 255, 255);
  doc.text(sla.title, marginX, 19.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Version: ${party?.version || '2026-v2.1'}   |   Governing Entity: Vernunt Ventures LLP, Bengaluru   |   Available Lifetime`,
    marginX,
    27
  );

  y = 42;

  // Party Record Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(marginX, y, contentWidth, 24, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(15, 23, 42);
  doc.text('RECORD DETAILS', marginX + 4, y + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(51, 65, 85);
  const col2 = marginX + contentWidth / 2 + 2;
  doc.text(`User / Signatory: ${party?.name || 'Platform User (Public Reference Copy)'}`, marginX + 4, y + 12);
  doc.text(`Role / Entity: ${party?.entityType || party?.role || sla.role}`, col2, y + 12);
  doc.text(`Email: ${party?.email || 'Not signed in / Public Copy'}`, marginX + 4, y + 17.5);
  doc.text(
    `Accepted On: ${
      party?.acceptedAt
        ? new Date(party.acceptedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST'
        : 'Reference copy — downloaded anytime'
    }`,
    col2,
    y + 17.5
  );
  y += 30;

  // Overview
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('1. OVERVIEW & SCOPE', marginX, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(51, 65, 85);
  const overviewLines: string[] = doc.splitTextToSize(sla.overview, contentWidth);
  for (const line of overviewLines) {
    ensureSpace(5);
    doc.text(line, marginX, y);
    y += 4;
  }
  y += 3;

  // Metrics & Obligations
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('2. SERVICE LEVELS, SAFETY STANDARDS & CONSEQUENCES', marginX, y);
  y += 5;

  for (const m of sla.metrics) {
    const descLines: string[] = doc.splitTextToSize(m.description, contentWidth - 8);
    const conseqLines: string[] = doc.splitTextToSize(`Breach Consequence: ${m.consequence}`, contentWidth - 8);
    const boxH = 11 + descLines.length * 3.8 + conseqLines.length * 3.6;
    ensureSpace(boxH + 3);

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(marginX, y, contentWidth, boxH, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.3);
    doc.setTextColor(15, 23, 42);
    doc.text(m.metric, marginX + 4, y + 5.5);

    doc.setFont('courier', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(5, 150, 105);
    doc.text(`Target: ${m.target}`, pageWidth - marginX - 4, y + 5.5, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(51, 65, 85);
    let innerY = y + 10.2;
    for (const line of descLines) {
      doc.text(line, marginX + 4, innerY);
      innerY += 3.8;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.3);
    doc.setTextColor(185, 28, 28);
    for (const line of conseqLines) {
      doc.text(line, marginX + 4, innerY);
      innerY += 3.6;
    }

    y += boxH + 3;
  }

  // Statutory Backing
  ensureSpace(22);
  y += 2;
  doc.setFillColor(238, 242, 255);
  doc.setDrawColor(165, 180, 252);
  const statLines: string[] = doc.splitTextToSize(
    `Statutory Backing & Applicable Indian Laws: ${sla.statutoryBacking}`,
    contentWidth - 8
  );
  const statBoxH = 8 + statLines.length * 4;
  doc.roundedRect(marginX, y, contentWidth, statBoxH, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(49, 46, 129);
  statLines.forEach((line, idx) => {
    doc.text(line, marginX + 4, y + 5.8 + idx * 4);
  });

  // Page X of Y Footer
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.line(marginX, pageHeight - 10.5, pageWidth - marginX, pageHeight - 10.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Vernunt Ventures LLP  •  ${sla.title}  •  support@vernunt.com`,
      marginX,
      pageHeight - 6.2
    );
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - marginX, pageHeight - 6.2, { align: 'right' });
  }

  const safeName = sla.title.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48);
  doc.save(`Vernunt_${safeName}.pdf`);
}
