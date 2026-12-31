export type VendorBusinessEntityType =
  | 'Individual'
  | 'Sole Proprietorship'
  | 'Partnership'
  | 'Limited Liability Partnership'
  | 'Private Limited'
  | 'Public Limited';

export const VENDOR_BUSINESS_ENTITY_OPTIONS: Array<{
  value: VendorBusinessEntityType;
  label: string;
  shortDesc: string;
}> = [
  {
    value: 'Individual',
    label: 'Individual',
    shortDesc: 'Individual seller, home creator, or artisan without a registered company',
  },
  {
    value: 'Sole Proprietorship',
    label: 'Sole Proprietorship',
    shortDesc: 'Single individual owner operating under a personal or trade name',
  },
  {
    value: 'Partnership',
    label: 'Partnership',
    shortDesc: 'Two or more partners operating under a Partnership Deed',
  },
  {
    value: 'Limited Liability Partnership',
    label: 'Limited Liability Partnership (LLP)',
    shortDesc: 'MCA-registered LLP with LLPIN and designated partners',
  },
  {
    value: 'Private Limited',
    label: 'Private Limited',
    shortDesc: 'MCA-incorporated Private Limited Company (Pvt. Ltd.) with CIN',
  },
  {
    value: 'Public Limited',
    label: 'Public Limited',
    shortDesc: 'Public Limited Company with CIN & Commencement of Business certificate',
  },
];

export interface EntityStatutoryField {
  key: string;
  label: string;
  placeholder: string;
  required: boolean;
  helperText?: string;
  uppercase?: boolean;
  maxLength?: number;
}

export interface EntityKycDocumentRequirement {
  id: string;
  label: string;
  description: string;
  required: boolean;
  acceptedFormats: string;
}

export interface EntityOnboardingSpec {
  entityType: VendorBusinessEntityType;
  summary: string;
  statutoryFields: EntityStatutoryField[];
  requiredDocuments: EntityKycDocumentRequirement[];
}

export function normalizeBusinessEntityType(raw?: string): VendorBusinessEntityType {
  const val = String(raw || '').trim().toLowerCase();
  if (val.includes('public')) return 'Public Limited';
  if (val.includes('private') || val.includes('pvt')) return 'Private Limited';
  if (val.includes('llp') || val.includes('limited liability')) return 'Limited Liability Partnership';
  if (val.includes('partnership')) return 'Partnership';
  if (val.includes('individual')) return 'Individual';
  return 'Sole Proprietorship';
}

export const VENDOR_ENTITY_ONBOARDING_SPECS: Record<VendorBusinessEntityType, EntityOnboardingSpec> = {
  Individual: {
    entityType: 'Individual',
    summary: 'Personal KYC (PAN, Aadhaar & Date of Birth) and personal bank proof for individual sellers, home creators, or artisans. GSTIN is optional unless applicable.',
    statutoryFields: [
      {
        key: 'individualPan',
        label: 'Individual PAN Number',
        placeholder: 'e.g. ABCDE1234F',
        required: true,
        uppercase: true,
        maxLength: 10,
      },
      {
        key: 'individualAadhaar',
        label: 'Aadhaar Number (12 digits or last 4 masked)',
        placeholder: 'e.g. XXXX-XXXX-4821',
        required: true,
        maxLength: 14,
      },
      {
        key: 'individualDob',
        label: 'Date of Birth (18+ Verification)',
        placeholder: 'DD/MM/YYYY',
        required: true,
        maxLength: 10,
        helperText: 'Must match the date of birth printed on your PAN / Aadhaar card',
      },
      {
        key: 'gstin',
        label: 'GSTIN Number (Optional)',
        placeholder: 'e.g. 29ABCDE1234F1Z5',
        required: false,
        uppercase: true,
        maxLength: 15,
        helperText: 'Optional for Individual sellers under GST exemption threshold',
      },
    ],
    requiredDocuments: [
      {
        id: 'individual_pan_card',
        label: 'Individual PAN Card',
        description: 'Clear scan/photo of your personal PAN card',
        required: true,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
      {
        id: 'individual_aadhaar_kyc',
        label: 'Aadhaar / Government Photo ID',
        description: 'Front & back copy (masked Aadhaar accepted) for identity & address verification',
        required: true,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
      {
        id: 'cancelled_cheque',
        label: 'Cancelled Cheque / Bank Passbook Front Page',
        description: 'Must clearly display your name (matching PAN), account number, and IFSC code',
        required: true,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
      {
        id: 'individual_address_proof',
        label: 'Residential Address Proof (Optional)',
        description: 'Recent utility bill or rental agreement if different from Aadhaar address',
        required: false,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
      {
        id: 'gst_certificate_optional',
        label: 'GST Registration Certificate (Optional)',
        description: 'Upload only if you are GST registered',
        required: false,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
    ],
  },
  'Sole Proprietorship': {
    entityType: 'Sole Proprietorship',
    summary: 'Individual proprietor KYC, bank account verification, and optional business registration proof (GST / Udyam MSME / Shop Act).',
    statutoryFields: [
      {
        key: 'proprietorPan',
        label: 'Proprietor PAN Number',
        placeholder: 'e.g. ABCDE1234F',
        required: true,
        uppercase: true,
        maxLength: 10,
      },
      {
        key: 'proprietorAadhaar',
        label: 'Proprietor Aadhaar Number (12 digits or last 4 masked)',
        placeholder: 'e.g. XXXX-XXXX-4821',
        required: true,
        maxLength: 14,
      },
      {
        key: 'businessRegNumber',
        label: 'GSTIN / Udyam MSME / Shop & Establishment Reg. No. (Optional)',
        placeholder: 'e.g. 29ABCDE1234F1Z5 or UDYAM-KA-03-0012345',
        required: false,
        uppercase: true,
        helperText: 'Optional for Sole Proprietorship — enter if you have GST, Udyam MSME, or Shop Act registration',
      },
    ],
    requiredDocuments: [
      {
        id: 'proprietor_pan_card',
        label: 'Proprietor PAN Card',
        description: 'Clear scan/photo of individual proprietor PAN card',
        required: true,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
      {
        id: 'proprietor_aadhaar_kyc',
        label: 'Proprietor Aadhaar / Government Photo ID',
        description: 'Front & back copy (masked Aadhaar accepted) for identity & address KYC',
        required: true,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
      {
        id: 'business_registration_proof',
        label: 'Business Registration Proof (GST / Udyam / Shop Act) (Optional)',
        description: 'Optional — GST Registration Certificate, Udyam MSME Certificate, or Shop & Establishment License if available',
        required: false,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
      {
        id: 'cancelled_cheque',
        label: 'Cancelled Cheque / Bank Passbook Front Page',
        description: 'Must clearly display beneficiary name, account number, and IFSC code',
        required: true,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
      {
        id: 'address_proof_optional',
        label: 'Business Premise Address Proof (Optional)',
        description: 'Recent electricity bill, utility bill, or commercial rent agreement',
        required: false,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
    ],
  },
  Partnership: {
    entityType: 'Partnership',
    summary: 'Firm PAN, Partnership Deed, partner KYC, authorization letter, GST certificate, and firm bank proof.',
    statutoryFields: [
      {
        key: 'firmPan',
        label: 'Partnership Firm PAN Number',
        placeholder: 'e.g. AABFP1234K',
        required: true,
        uppercase: true,
        maxLength: 10,
      },
      {
        key: 'partnershipDeedRef',
        label: 'Partnership Deed Registration No. / Execution Date',
        placeholder: 'e.g. ROF-BLR-2023-4192 / 14-06-2023',
        required: true,
      },
      {
        key: 'gstin',
        label: 'Firm GSTIN Number',
        placeholder: 'e.g. 29AABFP1234K1Z2',
        required: true,
        uppercase: true,
        maxLength: 15,
      },
      {
        key: 'managingPartnerName',
        label: 'Authorized / Managing Partner Full Name & PAN',
        placeholder: 'e.g. Rajesh Nair (ABCPR1122D)',
        required: true,
      },
    ],
    requiredDocuments: [
      {
        id: 'firm_pan_card',
        label: 'Partnership Firm PAN Card',
        description: 'Official PAN card issued in the name of the partnership firm',
        required: true,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
      {
        id: 'partnership_deed',
        label: 'Registered / Notarized Partnership Deed',
        description: 'Complete copy showing all partners and profit/authority clauses',
        required: true,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
      {
        id: 'gst_certificate',
        label: 'GST Registration Certificate (REG-06)',
        description: 'Valid GST certificate showing principal place of business',
        required: true,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
      {
        id: 'partner_kyc',
        label: 'Authorized Partner KYC (PAN & Aadhaar)',
        description: 'Self-attested PAN and Aadhaar copy of managing/authorized partner',
        required: true,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
      {
        id: 'partner_authorization_letter',
        label: 'Partner Authorization Letter',
        description: 'Letter signed by partners authorizing signatory to operate the Vernunt store',
        required: true,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
      {
        id: 'firm_cancelled_cheque',
        label: 'Firm Current Account Cancelled Cheque',
        description: 'Pre-printed cheque bearing firm name, account number, and IFSC',
        required: true,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
    ],
  },
  'Limited Liability Partnership': {
    entityType: 'Limited Liability Partnership',
    summary: 'MCA Certificate of Incorporation, LLPIN, LLP Agreement, Designated Partner DIN/DPIN KYC, and LLP bank proof.',
    statutoryFields: [
      {
        key: 'llpin',
        label: 'LLPIN (7-Character MCA LLP Identification No.)',
        placeholder: 'e.g. AAB-1234',
        required: true,
        uppercase: true,
        maxLength: 10,
      },
      {
        key: 'llpPan',
        label: 'LLP PAN Number',
        placeholder: 'e.g. AAFFV5678M',
        required: true,
        uppercase: true,
        maxLength: 10,
      },
      {
        key: 'gstin',
        label: 'LLP GSTIN Number',
        placeholder: 'e.g. 29AAFFV5678M1Z8',
        required: true,
        uppercase: true,
        maxLength: 15,
      },
      {
        key: 'designatedPartnerDin',
        label: 'Designated Partner DIN / DPIN',
        placeholder: '8-digit DIN / DPIN (e.g. 08451290)',
        required: true,
        maxLength: 8,
      },
    ],
    requiredDocuments: [
      {
        id: 'llp_coi',
        label: 'Certificate of Incorporation (LLP)',
        description: 'MCA-issued Certificate of Incorporation displaying LLPIN',
        required: true,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
      {
        id: 'llp_agreement',
        label: 'Executed LLP Agreement (Form 3)',
        description: 'Signed LLP Agreement detailing designated partners & authority',
        required: true,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
      {
        id: 'llp_pan_card',
        label: 'LLP PAN Card',
        description: 'PAN card registered in the legal name of the LLP',
        required: true,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
      {
        id: 'llp_gst_certificate',
        label: 'GST Registration Certificate',
        description: 'Active GSTIN certificate for the LLP',
        required: true,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
      {
        id: 'designated_partner_kyc',
        label: 'Designated Partner KYC (PAN & Aadhaar)',
        description: 'Identity & address proof of designated partner signing the agreement',
        required: true,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
      {
        id: 'llp_resolution',
        label: 'Designated Partners Resolution / Authorization',
        description: 'Resolution on LLP letterhead authorizing store onboarding & payouts',
        required: true,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
      {
        id: 'llp_cancelled_cheque',
        label: 'LLP Current Account Cancelled Cheque',
        description: 'Pre-printed cheque in the exact LLP legal name',
        required: true,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
    ],
  },
  'Private Limited': {
    entityType: 'Private Limited',
    summary: 'MCA Certificate of Incorporation (CIN), MOA & AOA, Company PAN, GST, Board Resolution, and Director KYC.',
    statutoryFields: [
      {
        key: 'cin',
        label: 'CIN (21-Character Corporate Identity Number)',
        placeholder: 'e.g. U52609KA2023PTC174821',
        required: true,
        uppercase: true,
        maxLength: 21,
      },
      {
        key: 'companyPan',
        label: 'Company PAN Number',
        placeholder: 'e.g. AAACV1234P',
        required: true,
        uppercase: true,
        maxLength: 10,
      },
      {
        key: 'gstin',
        label: 'Company GSTIN Number',
        placeholder: 'e.g. 29AAACV1234P1Z5',
        required: true,
        uppercase: true,
        maxLength: 15,
      },
      {
        key: 'directorDin',
        label: 'Authorized Director DIN',
        placeholder: '8-digit DIN (e.g. 09123456)',
        required: true,
        maxLength: 8,
      },
    ],
    requiredDocuments: [
      {
        id: 'pvt_coi',
        label: 'Certificate of Incorporation (COI)',
        description: 'MCA Certificate of Incorporation showing CIN and company name',
        required: true,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
      {
        id: 'pvt_moa_aoa',
        label: 'Memorandum & Articles of Association (MOA & AOA)',
        description: 'MCA-filed MOA & AOA (first pages + objects & subscribers)',
        required: true,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
      {
        id: 'pvt_pan_card',
        label: 'Company PAN Card',
        description: 'Official corporate PAN card issued to the Private Limited company',
        required: true,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
      {
        id: 'pvt_gst_certificate',
        label: 'GST Registration Certificate',
        description: 'Active GSTIN certificate matching registered/warehouse state',
        required: true,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
      {
        id: 'pvt_board_resolution',
        label: 'Board Resolution for Authorized Signatory',
        description: 'Certified true copy on company letterhead signed by directors with seal',
        required: true,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
      {
        id: 'pvt_director_kyc',
        label: 'Authorized Director KYC (PAN & Aadhaar)',
        description: 'Self-attested PAN and Aadhaar of the authorized signatory director',
        required: true,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
      {
        id: 'pvt_cancelled_cheque',
        label: 'Company Current Account Cancelled Cheque',
        description: 'Pre-printed cheque showing company name, A/C no., and IFSC',
        required: true,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
    ],
  },
  'Public Limited': {
    entityType: 'Public Limited',
    summary: 'MCA COI (CIN), Certificate of Commencement of Business (INC-20A), MOA/AOA, Company PAN, GST, Board Resolution & Director/CS KYC.',
    statutoryFields: [
      {
        key: 'cin',
        label: 'CIN (21-Character Corporate Identity Number)',
        placeholder: 'e.g. L52609KA2018PLC118920',
        required: true,
        uppercase: true,
        maxLength: 21,
      },
      {
        key: 'commencementRef',
        label: 'Certificate of Commencement of Business (INC-20A Ref)',
        placeholder: 'e.g. SRN-F82910432 / Commencement Date',
        required: true,
      },
      {
        key: 'companyPan',
        label: 'Company PAN Number',
        placeholder: 'e.g. AAACP9876L',
        required: true,
        uppercase: true,
        maxLength: 10,
      },
      {
        key: 'gstin',
        label: 'Company GSTIN Number',
        placeholder: 'e.g. 29AAACP9876L1Z9',
        required: true,
        uppercase: true,
        maxLength: 15,
      },
      {
        key: 'directorDin',
        label: 'Authorized Director / CS DIN or Membership No.',
        placeholder: '8-digit DIN or ICSI Membership No.',
        required: true,
      },
    ],
    requiredDocuments: [
      {
        id: 'pub_coi',
        label: 'Certificate of Incorporation (COI)',
        description: 'MCA Certificate of Incorporation for the Public Limited company',
        required: true,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
      {
        id: 'pub_commencement_cert',
        label: 'Certificate of Commencement of Business (INC-20A)',
        description: 'Mandatory MCA commencement certificate for Public Limited companies',
        required: true,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
      {
        id: 'pub_moa_aoa',
        label: 'Memorandum & Articles of Association (MOA & AOA)',
        description: 'Certified MOA & AOA of the Public Limited entity',
        required: true,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
      {
        id: 'pub_pan_card',
        label: 'Company PAN Card',
        description: 'Corporate PAN card of the Public Limited company',
        required: true,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
      {
        id: 'pub_gst_certificate',
        label: 'GST Registration Certificate',
        description: 'Active GSTIN certificate for the operating state',
        required: true,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
      {
        id: 'pub_board_resolution',
        label: 'Board Resolution with Company Seal',
        description: 'Certified Board Resolution authorizing signatory & settlement bank account',
        required: true,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
      {
        id: 'pub_director_kyc',
        label: 'Authorized Signatory / Director KYC (PAN & Aadhaar)',
        description: 'Verified KYC proof of the authorized signatory',
        required: true,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
      {
        id: 'pub_cancelled_cheque',
        label: 'Company Current Account Cancelled Cheque',
        description: 'Pre-printed corporate cheque displaying company name, A/C no. & IFSC',
        required: true,
        acceptedFormats: '.pdf,.jpg,.jpeg,.png',
      },
    ],
  },
};

export interface UploadedKycDoc {
  fileName: string;
  fileSizeKB: number;
  uploadedAt: string;
  dataUrl?: string;
  fileUrl?: string;
  mimeType?: string;
  docId?: string;
}

export function validateEntityKycCompletion(
  businessType: string,
  statutoryValues: Record<string, string>,
  uploadedDocs: Record<string, UploadedKycDoc>
): { valid: boolean; missingFields: string[]; missingDocuments: string[] } {
  const normalized = normalizeBusinessEntityType(businessType);
  const spec = VENDOR_ENTITY_ONBOARDING_SPECS[normalized];

  const missingFields = spec.statutoryFields
    .filter((f) => {
      const val = String(statutoryValues[f.key] || '').trim();
      if (f.required && !val) return true;
      if (normalized === 'Individual' && f.key === 'individualPan' && val) {
        return !/^[A-Z]{5}[0-9]{4}[A-Z]$/i.test(val);
      }
      if (normalized === 'Individual' && f.key === 'individualAadhaar' && val) {
        const cleaned = val.replace(/[\s-]/g, '').toUpperCase();
        return !/^(\d{12}|X{8}\d{4})$/.test(cleaned);
      }
      return false;
    })
    .map((f) => f.label);

  const missingDocuments = spec.requiredDocuments
    .filter((d) => d.required && !uploadedDocs[d.id]?.fileName)
    .map((d) => d.label);

  return {
    valid: missingFields.length === 0 && missingDocuments.length === 0,
    missingFields,
    missingDocuments,
  };
}
