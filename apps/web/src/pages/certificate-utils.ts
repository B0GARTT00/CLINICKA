import type { MedicalCertificate } from '../services/api';

export function certificateDisplayState(certificate: Pick<MedicalCertificate, 'status' | 'validUntil'>) {
  if (certificate.status === 'REVOKED') return 'REVOKED';
  if (certificate.status === 'CORRECTED') return 'CORRECTED';
  if (certificate.validUntil && new Date(certificate.validUntil).getTime() < Date.now()) return 'EXPIRED';
  return certificate.status || 'ACTIVE';
}

export function certificateExpiryLabel(certificate: Pick<MedicalCertificate, 'validUntil'>) {
  if (!certificate.validUntil) return 'No expiration date';
  const expired = new Date(certificate.validUntil).getTime() < Date.now();
  return `${expired ? 'Expired' : 'Valid until'} ${new Date(certificate.validUntil).toLocaleDateString()}`;
}

/** A4 width in CSS pixels, so the PDF layout does not depend on the viewer's screen size. */
const A4_WIDTH_PX = 794;
/** A certificate up to this many pages tall is scaled down to one page; longer ones continue on further pages. */
const MAX_SINGLE_PAGE_OVERFLOW = 1.25;

/** Saves the open certificate preview as an A4 PDF that matches what is shown on screen. */
export async function downloadCertificatePdf(certificate: Pick<MedicalCertificate, 'certificateNumber'>) {
  const node = document.getElementById('certificate-print');
  if (!node) throw new Error('Open the certificate preview before downloading it.');
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas-pro'), import('jspdf')]);
  const canvas = await html2canvas(node, {
    scale: 2,
    backgroundColor: '#ffffff',
    windowWidth: 1280,
    onclone: (_document, clone) => {
      clone.style.width = `${A4_WIDTH_PX}px`;
      clone.style.maxWidth = 'none';
      clone.style.margin = '0';
    },
  });
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const image = canvas.toDataURL('image/jpeg', 0.92);
  const fullWidthHeight = (canvas.height * pageWidth) / canvas.width;
  if (fullWidthHeight <= pageHeight * MAX_SINGLE_PAGE_OVERFLOW) {
    // Shrink a slightly long certificate so it stays on one page instead of spilling a few lines.
    const height = Math.min(fullWidthHeight, pageHeight);
    const width = (canvas.width * height) / canvas.height;
    pdf.addImage(image, 'JPEG', (pageWidth - width) / 2, 0, width, height, 'certificate', 'FAST');
  } else {
    for (let offset = 0; offset < fullWidthHeight - 1; offset += pageHeight) {
      if (offset > 0) pdf.addPage();
      pdf.addImage(image, 'JPEG', 0, -offset, pageWidth, fullWidthHeight, 'certificate', 'FAST');
    }
  }
  pdf.save(`${certificate.certificateNumber}.pdf`);
}
