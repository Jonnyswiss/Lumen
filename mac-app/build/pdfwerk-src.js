// PDF-Bearbeiter: pdf-lib (MIT) zum Schreiben von PDFs, docx (MIT) für Word-Dateien, fontkit (MIT) für Ersatzschriften. Wird zu ui/pdfwerk.js gebündelt.
export { PDFDocument, StandardFonts, rgb, degrees, BlendMode, LineCapStyle, PDFName, PDFString, PDFHexString, PDFTextField, PDFCheckBox, PDFDropdown, PDFRadioGroup, PDFOptionList } from 'pdf-lib';
export { Document, Packer, Paragraph, TextRun, ImageRun, HeadingLevel, PageBreak, AlignmentType } from 'docx';
export { default as fontkit } from '@pdf-lib/fontkit';
export * as PT from './pdftext.js';
