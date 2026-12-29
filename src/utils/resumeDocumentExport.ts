import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
} from 'docx';
import { jsPDF } from 'jspdf';
import { CareerDocumentItem, TailoredResumeDraft, TailoredResumeStructured } from '../types';
import { COUNTRY_RESUME_FORMATS } from '../data/countryResumeFormats';

export type ResumePaperSize = 'a4' | 'letter';

function resolvePaperSize(countryFormatId?: string, targetCountry?: string): ResumePaperSize {
  if (countryFormatId) {
    const exact = COUNTRY_RESUME_FORMATS.find((f) => f.id === countryFormatId);
    if (exact) {
      const label = (exact.paperSize || '').toLowerCase();
      if (label.includes('letter')) return 'letter';
      if (label.includes('a4')) return 'a4';
    }
  }
  const c = (targetCountry || '').toLowerCase();
  if (
    c === 'us' ||
    c === 'usa' ||
    c === 'ca' ||
    c === 'canada' ||
    c.includes('united states') ||
    c.includes('north america')
  ) {
    return 'letter';
  }
  return 'a4';
}

export function slugifyResumeFilename(raw: string, ext: 'pdf' | 'docx'): string {
  const clean = (raw || 'resume')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
  return `${clean || 'resume'}.${ext}`;
}

/**
 * Normalizes smart punctuation and Unicode symbols that built-in PDF Helvetica
 * (WinAnsi) can garble, ensuring 100% clean ATS text extraction.
 */
function normalizePdfText(raw: string): string {
  return String(raw || '')
    .replace(/[\u2018\u2019\u2032]/g, "'")
    .replace(/[\u201C\u201D\u2033]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00A0/g, ' ')
    .replace(/\u2192/g, '->')
    .replace(/\u2022/g, '-')
    .replace(/\u00B7/g, '|')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function stripInlineMarkdown(raw: string): string {
  return String(raw || '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}

function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

// ============================================================================
// 1. REAL ATS SELECTABLE-TEXT VECTOR PDF BUILDER (jsPDF)
// ============================================================================

export function buildTailoredResumePdfBlob(draft: TailoredResumeDraft): {
  blob: Blob;
  fileName: string;
  paperSize: ResumePaperSize;
} {
  const paperSize = resolvePaperSize(draft.countryFormatId, draft.targetCountry);
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: paperSize,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 16;
  const marginTop = 15;
  const marginBottom = 15;
  const contentWidth = pageWidth - marginX * 2;
  let y = marginTop;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - marginBottom) {
      doc.addPage();
      y = marginTop;
    }
  };

  const addSectionHeading = (title: string) => {
    ensureSpace(12);
    y += 3.5;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(normalizePdfText(title).toUpperCase(), marginX, y);
    y += 1.6;
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.35);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 4;
  };

  const addWrappedParagraph = (text: string, fontSize = 9.2, color: [number, number, number] = [30, 41, 59], lineHeight = 4.2) => {
    const clean = normalizePdfText(text);
    if (!clean) return;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(color[0], color[1], color[2]);
    const lines = doc.splitTextToSize(clean, contentWidth) as string[];
    for (const line of lines) {
      ensureSpace(lineHeight + 1);
      doc.text(line, marginX, y);
      y += lineHeight;
    }
    y += 1.2;
  };

  const addBullet = (text: string) => {
    const clean = normalizePdfText(text).replace(/^[-*]\s+/, '');
    if (!clean) return;
    const indent = 4.2;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.0);
    doc.setTextColor(30, 41, 59);
    const lines = doc.splitTextToSize(clean, contentWidth - indent) as string[];
    lines.forEach((line, idx) => {
      ensureSpace(4.4);
      if (idx === 0) {
        doc.setFillColor(51, 65, 85);
        doc.circle(marginX + 1.4, y - 1.1, 0.55, 'F');
      }
      doc.text(line, marginX + indent, y);
      y += 4.0;
    });
    y += 0.5;
  };

  const s: TailoredResumeStructured = draft.structured;

  // Header Block
  const displayName = normalizePdfText(s.fullName || draft.title || 'Candidate Resume');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(15, 23, 42);
  doc.text(displayName, pageWidth / 2, y, { align: 'center' });
  y += 5.8;

  if (s.headline) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(51, 65, 85);
    const hlLines = doc.splitTextToSize(normalizePdfText(s.headline), contentWidth) as string[];
    for (const line of hlLines) {
      doc.text(line, pageWidth / 2, y, { align: 'center' });
      y += 4.2;
    }
  }

  if (s.contactLine) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    const cLines = doc.splitTextToSize(normalizePdfText(s.contactLine), contentWidth) as string[];
    for (const line of cLines) {
      doc.text(line, pageWidth / 2, y, { align: 'center' });
      y += 3.8;
    }
  }

  y += 1.5;
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.5);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 2;

  // Summary
  if (s.summary?.trim()) {
    addSectionHeading('Professional Summary');
    addWrappedParagraph(s.summary);
  }

  // Core Skills
  if (s.coreSkills?.length > 0) {
    addSectionHeading('Core Skills & Competencies');
    addWrappedParagraph(s.coreSkills.join(', '), 9.0);
  }

  // Experience
  if (s.experience?.length > 0) {
    addSectionHeading('Professional Experience');
    for (const exp of s.experience) {
      ensureSpace(12);
      const roleLine = normalizePdfText(
        [exp.role, exp.company].filter(Boolean).join(' - ')
      );
      const metaLine = normalizePdfText(
        [exp.location, exp.duration].filter(Boolean).join(' | ')
      );

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42);
      const metaWidth = metaLine ? doc.getTextWidth(metaLine) + 4 : 0;
      const maxRoleWidth = Math.max(contentWidth - metaWidth, contentWidth * 0.55);
      const roleWrapped = doc.splitTextToSize(roleLine, maxRoleWidth) as string[];

      doc.text(roleWrapped[0] || roleLine, marginX, y);
      if (metaLine) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(71, 85, 105);
        doc.text(metaLine, pageWidth - marginX, y, { align: 'right' });
      }
      y += 4.3;

      for (let i = 1; i < roleWrapped.length; i += 1) {
        ensureSpace(4.2);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(15, 23, 42);
        doc.text(roleWrapped[i], marginX, y);
        y += 4.2;
      }

      for (const b of exp.bullets || []) {
        addBullet(b);
      }
      y += 1.6;
    }
  }

  // Education
  if (s.education?.length > 0) {
    addSectionHeading('Education');
    for (const edu of s.education) {
      ensureSpace(9);
      const left = normalizePdfText([edu.degree, edu.institution].filter(Boolean).join(' - '));
      const right = normalizePdfText(edu.year || '');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.2);
      doc.setTextColor(15, 23, 42);
      doc.text(left, marginX, y);
      if (right) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(71, 85, 105);
        doc.text(right, pageWidth - marginX, y, { align: 'right' });
      }
      y += 4.1;
      if (edu.details?.trim()) {
        addWrappedParagraph(edu.details, 8.8, [71, 85, 105], 3.9);
      }
    }
  }

  // Projects & Certifications
  if (s.projectsAndCertifications?.length > 0) {
    addSectionHeading('Projects & Certifications');
    for (const item of s.projectsAndCertifications) {
      addBullet(item);
    }
  }

  doc.setProperties({
    title: draft.title || `${displayName} Resume`,
    subject: draft.targetRole || 'ATS-Compliant Resume',
    author: s.fullName || 'PathFinder Studio',
    creator: 'PathFinder Studio',
  });

  const blob = doc.output('blob');
  return {
    blob,
    fileName: slugifyResumeFilename(draft.title || displayName, 'pdf'),
    paperSize,
  };
}

export function exportTailoredResumeAsPdf(draft: TailoredResumeDraft): {
  fileName: string;
  paperSize: ResumePaperSize;
} {
  const result = buildTailoredResumePdfBlob(draft);
  triggerBlobDownload(result.blob, result.fileName);
  return { fileName: result.fileName, paperSize: result.paperSize };
}

// ============================================================================
// 2. REAL MICROSOFT WORD .DOCX BUILDER (docx OOXML)
// ============================================================================

function makeDocxSectionHeading(title: string): Paragraph {
  return new Paragraph({
    spacing: { before: 200, after: 80 },
    border: {
      bottom: { color: '64748B', space: 3, size: 6, style: BorderStyle.SINGLE },
    },
    children: [
      new TextRun({
        text: title.toUpperCase(),
        bold: true,
        size: 19, // 9.5 pt
        font: 'Calibri',
        color: '0F172A',
      }),
    ],
  });
}

function makeDocxBullet(text: string): Paragraph {
  return new Paragraph({
    bullet: { level: 0 },
    spacing: { before: 20, after: 45 },
    children: [
      new TextRun({
        text: stripInlineMarkdown(text).replace(/^[-*•]\s+/, ''),
        size: 19, // 9.5 pt
        font: 'Calibri',
        color: '1E293B',
      }),
    ],
  });
}

export async function buildTailoredResumeDocxBlob(draft: TailoredResumeDraft): Promise<{
  blob: Blob;
  fileName: string;
  paperSize: ResumePaperSize;
}> {
  const paperSize = resolvePaperSize(draft.countryFormatId, draft.targetCountry);
  const s = draft.structured;

  // Dimensions in twips (1440 twips = 1 inch)
  const pageDims =
    paperSize === 'letter'
      ? { width: 12240, height: 15840 } // 8.5 x 11 in
      : { width: 11906, height: 16838 }; // 210 x 297 mm

  const children: Paragraph[] = [];

  // Name
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      heading: HeadingLevel.TITLE,
      spacing: { before: 0, after: 60 },
      children: [
        new TextRun({
          text: s.fullName || draft.title || 'Candidate Resume',
          bold: true,
          size: 34, // 17 pt
          font: 'Calibri',
          color: '0F172A',
        }),
      ],
    })
  );

  // Headline
  if (s.headline?.trim()) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 40 },
        children: [
          new TextRun({
            text: stripInlineMarkdown(s.headline),
            bold: true,
            size: 20,
            font: 'Calibri',
            color: '334155',
          }),
        ],
      })
    );
  }

  // Contact line
  if (s.contactLine?.trim()) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 120 },
        border: {
          bottom: { color: '0F172A', space: 6, size: 10, style: BorderStyle.SINGLE },
        },
        children: [
          new TextRun({
            text: stripInlineMarkdown(s.contactLine),
            size: 18,
            font: 'Calibri',
            color: '475569',
          }),
        ],
      })
    );
  }

  // Summary
  if (s.summary?.trim()) {
    children.push(makeDocxSectionHeading('Professional Summary'));
    children.push(
      new Paragraph({
        spacing: { before: 40, after: 80 },
        children: [
          new TextRun({
            text: stripInlineMarkdown(s.summary),
            size: 19,
            font: 'Calibri',
            color: '1E293B',
          }),
        ],
      })
    );
  }

  // Core Skills
  if (s.coreSkills?.length > 0) {
    children.push(makeDocxSectionHeading('Core Skills & Competencies'));
    children.push(
      new Paragraph({
        spacing: { before: 40, after: 80 },
        children: [
          new TextRun({
            text: s.coreSkills.map(stripInlineMarkdown).join(', '),
            size: 19,
            font: 'Calibri',
            color: '1E293B',
          }),
        ],
      })
    );
  }

  // Experience
  if (s.experience?.length > 0) {
    children.push(makeDocxSectionHeading('Professional Experience'));
    for (const exp of s.experience) {
      const roleLine = [exp.role, exp.company].filter(Boolean).join(' - ');
      const metaLine = [exp.location, exp.duration].filter(Boolean).join(' | ');
      children.push(
        new Paragraph({
          spacing: { before: 110, after: 35 },
          children: [
            new TextRun({
              text: stripInlineMarkdown(roleLine),
              bold: true,
              size: 20,
              font: 'Calibri',
              color: '0F172A',
            }),
            ...(metaLine
              ? [
                  new TextRun({
                    text: `   |   ${stripInlineMarkdown(metaLine)}`,
                    italics: true,
                    size: 18,
                    font: 'Calibri',
                    color: '475569',
                  }),
                ]
              : []),
          ],
        })
      );
      for (const bullet of exp.bullets || []) {
        children.push(makeDocxBullet(bullet));
      }
    }
  }

  // Education
  if (s.education?.length > 0) {
    children.push(makeDocxSectionHeading('Education'));
    for (const edu of s.education) {
      const left = [edu.degree, edu.institution].filter(Boolean).join(' - ');
      children.push(
        new Paragraph({
          spacing: { before: 80, after: 25 },
          children: [
            new TextRun({
              text: stripInlineMarkdown(left),
              bold: true,
              size: 19,
              font: 'Calibri',
              color: '0F172A',
            }),
            ...(edu.year
              ? [
                  new TextRun({
                    text: `   (${stripInlineMarkdown(edu.year)})`,
                    size: 18,
                    font: 'Calibri',
                    color: '475569',
                  }),
                ]
              : []),
          ],
        })
      );
      if (edu.details?.trim()) {
        children.push(
          new Paragraph({
            spacing: { before: 0, after: 45 },
            children: [
              new TextRun({
                text: stripInlineMarkdown(edu.details),
                size: 18,
                font: 'Calibri',
                color: '475569',
              }),
            ],
          })
        );
      }
    }
  }

  // Projects & Certifications
  if (s.projectsAndCertifications?.length > 0) {
    children.push(makeDocxSectionHeading('Projects & Certifications'));
    for (const item of s.projectsAndCertifications) {
      children.push(makeDocxBullet(item));
    }
  }

  const wordDoc = new Document({
    title: draft.title || `${s.fullName || 'Candidate'} Resume`,
    description: draft.targetRole || 'ATS-Compliant Resume',
    creator: 'PathFinder Studio',
    sections: [
      {
        properties: {
          page: {
            size: pageDims,
            margin: { top: 864, bottom: 864, left: 936, right: 936 }, // ~0.6in / 0.65in
          },
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(wordDoc);
  return {
    blob,
    fileName: slugifyResumeFilename(draft.title || s.fullName, 'docx'),
    paperSize,
  };
}

export async function exportTailoredResumeAsDocx(draft: TailoredResumeDraft): Promise<{
  fileName: string;
  paperSize: ResumePaperSize;
}> {
  const result = await buildTailoredResumeDocxBlob(draft);
  triggerBlobDownload(result.blob, result.fileName);
  return { fileName: result.fileName, paperSize: result.paperSize };
}

// ============================================================================
// 3. MARKDOWN / PLAIN-TEXT DOCUMENT VAULT EXPORTERS (PDF + DOCX)
// ============================================================================

export function buildMarkdownDocumentPdfBlob(docItem: Pick<CareerDocumentItem, 'title' | 'content' | 'countryFormatId' | 'targetCountry'>): {
  blob: Blob;
  fileName: string;
  paperSize: ResumePaperSize;
} {
  const paperSize = resolvePaperSize(docItem.countryFormatId, docItem.targetCountry);
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: paperSize,
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const marginX = 16;
  const marginTop = 15;
  const marginBottom = 15;
  const contentWidth = pageWidth - marginX * 2;
  let y = marginTop;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - marginBottom) {
      pdf.addPage();
      y = marginTop;
    }
  };

  const rawLines = (docItem.content || '').split(/\r?\n/);
  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      y += 2.2;
      continue;
    }
    if (/^###\s+/.test(trimmed)) {
      ensureSpace(8);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(9.6);
      pdf.setTextColor(15, 23, 42);
      const text = normalizePdfText(trimmed.replace(/^###\s+/, ''));
      for (const l of pdf.splitTextToSize(text, contentWidth) as string[]) {
        pdf.text(l, marginX, y);
        y += 4.3;
      }
      continue;
    }
    if (/^##\s+/.test(trimmed)) {
      ensureSpace(11);
      y += 2.5;
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(10.0);
      pdf.setTextColor(15, 23, 42);
      const text = normalizePdfText(trimmed.replace(/^##\s+/, '')).toUpperCase();
      pdf.text(text, marginX, y);
      y += 1.5;
      pdf.setDrawColor(100, 116, 139);
      pdf.setLineWidth(0.35);
      pdf.line(marginX, y, pageWidth - marginX, y);
      y += 4.0;
      continue;
    }
    if (/^#\s+/.test(trimmed)) {
      ensureSpace(12);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(15);
      pdf.setTextColor(15, 23, 42);
      const text = normalizePdfText(trimmed.replace(/^#\s+/, ''));
      for (const l of pdf.splitTextToSize(text, contentWidth) as string[]) {
        pdf.text(l, marginX, y);
        y += 6.0;
      }
      y += 1.0;
      continue;
    }
    if (/^[-*•]\s+/.test(trimmed)) {
      const bulletText = normalizePdfText(trimmed.replace(/^[-*•]\s+/, ''));
      const indent = 4.2;
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9.2);
      pdf.setTextColor(30, 41, 59);
      const lines = pdf.splitTextToSize(bulletText, contentWidth - indent) as string[];
      lines.forEach((line, idx) => {
        ensureSpace(4.4);
        if (idx === 0) {
          pdf.setFillColor(51, 65, 85);
          pdf.circle(marginX + 1.4, y - 1.1, 0.55, 'F');
        }
        pdf.text(line, marginX + indent, y);
        y += 4.1;
      });
      y += 0.4;
      continue;
    }

    const clean = normalizePdfText(trimmed);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9.2);
    pdf.setTextColor(30, 41, 59);
    for (const line of pdf.splitTextToSize(clean, contentWidth) as string[]) {
      ensureSpace(4.4);
      pdf.text(line, marginX, y);
      y += 4.1;
    }
  }

  pdf.setProperties({ title: docItem.title || 'Document', creator: 'PathFinder Studio' });
  return {
    blob: pdf.output('blob'),
    fileName: slugifyResumeFilename(docItem.title, 'pdf'),
    paperSize,
  };
}

export function exportMarkdownDocumentAsPdf(
  docItem: Pick<CareerDocumentItem, 'title' | 'content' | 'countryFormatId' | 'targetCountry'>
): { fileName: string; paperSize: ResumePaperSize } {
  const result = buildMarkdownDocumentPdfBlob(docItem);
  triggerBlobDownload(result.blob, result.fileName);
  return { fileName: result.fileName, paperSize: result.paperSize };
}

export async function buildMarkdownDocumentDocxBlob(
  docItem: Pick<CareerDocumentItem, 'title' | 'content' | 'countryFormatId' | 'targetCountry'>
): Promise<{
  blob: Blob;
  fileName: string;
  paperSize: ResumePaperSize;
}> {
  const paperSize = resolvePaperSize(docItem.countryFormatId, docItem.targetCountry);
  const pageDims =
    paperSize === 'letter'
      ? { width: 12240, height: 15840 }
      : { width: 11906, height: 16838 };

  const children: Paragraph[] = [];
  const rawLines = (docItem.content || '').split(/\r?\n/);

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      children.push(new Paragraph({ spacing: { before: 40, after: 40 }, children: [] }));
      continue;
    }
    if (/^#\s+/.test(trimmed)) {
      children.push(
        new Paragraph({
          heading: HeadingLevel.TITLE,
          spacing: { before: 0, after: 80 },
          children: [
            new TextRun({
              text: stripInlineMarkdown(trimmed.replace(/^#\s+/, '')),
              bold: true,
              size: 32,
              font: 'Calibri',
              color: '0F172A',
            }),
          ],
        })
      );
    } else if (/^##\s+/.test(trimmed)) {
      children.push(makeDocxSectionHeading(stripInlineMarkdown(trimmed.replace(/^##\s+/, ''))));
    } else if (/^###\s+/.test(trimmed)) {
      children.push(
        new Paragraph({
          spacing: { before: 100, after: 35 },
          children: [
            new TextRun({
              text: stripInlineMarkdown(trimmed.replace(/^###\s+/, '')),
              bold: true,
              size: 20,
              font: 'Calibri',
              color: '0F172A',
            }),
          ],
        })
      );
    } else if (/^[-*•]\s+/.test(trimmed)) {
      children.push(makeDocxBullet(trimmed.replace(/^[-*•]\s+/, '')));
    } else {
      children.push(
        new Paragraph({
          spacing: { before: 20, after: 45 },
          children: [
            new TextRun({
              text: stripInlineMarkdown(trimmed),
              size: 19,
              font: 'Calibri',
              color: '1E293B',
            }),
          ],
        })
      );
    }
  }

  const wordDoc = new Document({
    title: docItem.title || 'Document',
    creator: 'PathFinder Studio',
    sections: [
      {
        properties: {
          page: {
            size: pageDims,
            margin: { top: 864, bottom: 864, left: 936, right: 936 },
          },
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(wordDoc);
  return {
    blob,
    fileName: slugifyResumeFilename(docItem.title, 'docx'),
    paperSize,
  };
}

export async function exportMarkdownDocumentAsDocx(
  docItem: Pick<CareerDocumentItem, 'title' | 'content' | 'countryFormatId' | 'targetCountry'>
): Promise<{ fileName: string; paperSize: ResumePaperSize }> {
  const result = await buildMarkdownDocumentDocxBlob(docItem);
  triggerBlobDownload(result.blob, result.fileName);
  return { fileName: result.fileName, paperSize: result.paperSize };
}
