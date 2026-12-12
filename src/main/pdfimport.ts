import { PDFDocument } from 'pdf-lib';
import type { ImportPreview, ImportRequest, PickedPdf } from '../shared/api';
import {
  ANSWERS_SYSTEM, extractSystemForSubject, MAX_PROBLEMS_PER_IMPORT, matchAnswers, parseAnswers, parseProblems, splitDuplicates, validateRange,
  type PageRange,
} from '../core/importer';
import type { LlmFn } from './llm';
import type { Technique } from '../shared/techniques';
import { PROFILE_BATCH_SYSTEM, parseProfileBatch } from '../core/profile';

export interface ImporterDeps {
  llm: LlmFn;
  hasApiKey: () => boolean;
  /** Opens a file chooser and returns a PDF path, or null if cancelled. */
  choosePdf: () => Promise<string | null>;
  readFile: (path: string) => Promise<Uint8Array>;
  existingNumbers: (book: string) => string[];
  techniquesForSubject?: (subjectId: string) => Technique[];
}

const MAX_FILE_BYTES = 200 * 1024 * 1024;

export async function pageCountOf(bytes: Uint8Array): Promise<number> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  return doc.getPageCount();
}

/** Copy pages from..to (1-based, inclusive) into a new PDF and return it as base64. */
export async function slicePdf(bytes: Uint8Array, range: PageRange): Promise<string> {
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  const out = await PDFDocument.create();
  const idx = Array.from({ length: range.to - range.from + 1 }, (_, i) => range.from - 1 + i);
  const pages = await out.copyPages(src, idx);
  pages.forEach((p) => out.addPage(p));
  return Buffer.from(await out.save()).toString('base64');
}

export class PdfImporter {
  private picked: { path: string; name: string; pages: number } | null = null;

  constructor(private deps: ImporterDeps) {}

  /** Only a file the user chose in the dialog can be imported; the renderer never supplies a path. */
  async pickPdf(): Promise<PickedPdf | null> {
    const path = await this.deps.choosePdf();
    if (!path) return null;
    let bytes: Uint8Array;
    try {
      bytes = await this.deps.readFile(path);
    } catch {
      throw new Error('That file could not be read.');
    }
    if (bytes.byteLength > MAX_FILE_BYTES) throw new Error('That PDF is larger than 200 MB.');
    let pages: number;
    try {
      pages = await pageCountOf(bytes);
    } catch {
      throw new Error('That does not look like a readable PDF.');
    }
    const name = path.split(/[\\/]/).pop() ?? path;
    this.picked = { path, name, pages };
    return { name, pages };
  }

  private async ask(system: string, pdfBase64: string, instruction: string, maxTokens: number): Promise<string> {
    return this.deps.llm({
      system,
      maxTokens,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: pdfBase64 } },
            { type: 'text', text: instruction },
          ],
        },
      ],
    });
  }

  async preview(req: ImportRequest): Promise<ImportPreview> {
    if (!this.picked) throw new Error('Choose a PDF first.');
    if (!this.deps.hasApiKey()) throw new Error('Import needs the API key. Add one in Settings.');
    const book = req.book.trim();
    if (!book) throw new Error('Enter the book name.');
    const section = req.section?.trim() || 'Imported section';
    const problemsRange: PageRange = { from: req.from, to: req.to };
    const pe = validateRange(problemsRange, this.picked.pages, 'Problem pages');
    if (pe) throw new Error(pe);
    let answersRange: PageRange | null = null;
    if (req.answersFrom !== undefined || req.answersTo !== undefined) {
      answersRange = { from: Number(req.answersFrom), to: Number(req.answersTo) };
      const ae = validateRange(answersRange, this.picked.pages, 'Answer pages');
      if (ae) throw new Error(ae);
    }

    const bytes = await this.deps.readFile(this.picked.path);
    const warnings: string[] = [];

    const subjectId = req.subjectId ?? 'abstract_algebra';
    const subjectTechniques = this.deps.techniquesForSubject?.(subjectId);
    const reply = await this.ask(extractSystemForSubject(subjectId, subjectTechniques), await slicePdf(bytes, problemsRange), 'Extract the exercises from these pages.', 16000);
    const parsed = parseProblems(reply, subjectId, subjectTechniques);
    if (!parsed.ok) throw new Error(`Could not read the extraction: ${parsed.error}. Try a smaller page range.`);
    let { candidates } = parsed.value;
    if (parsed.value.dropped > 0) warnings.push(`${parsed.value.dropped} entries were skipped (no number, no statement, or a repeated number).`);
    if (candidates.length === 0) throw new Error('No exercises were found on those pages. Check the page range (PDF page numbers, not printed ones).');
    if (candidates.length > MAX_PROBLEMS_PER_IMPORT) {
      warnings.push(`Found ${candidates.length} exercises; only the first ${MAX_PROBLEMS_PER_IMPORT} are shown. Import the rest as a separate section.`);
      candidates = candidates.slice(0, MAX_PROBLEMS_PER_IMPORT);
    }

    let matched = 0;
    if (answersRange) {
      try {
        const r = await this.ask(ANSWERS_SYSTEM, await slicePdf(bytes, answersRange), 'Transcribe the answers and solutions.', 16000);
        const a = parseAnswers(r);
        if (a.ok) {
          const m = matchAnswers(candidates, a.value);
          candidates = m.candidates;
          matched = m.matched;
          if (a.value.size > 0 && matched === 0) warnings.push('Answers were found, but none matched these exercise numbers. Check the answer page range.');
        } else {
          warnings.push(`The answers could not be read (${a.error}). Problems were imported without them.`);
        }
      } catch (e) {
        warnings.push(`The answers could not be read (${(e as Error).message}). Problems were imported without them.`);
      }
    }

    try {
      const profileReply = await this.deps.llm({
        system: PROFILE_BATCH_SYSTEM,
        messages: [{ role: 'user', content: JSON.stringify(candidates.map((c) => ({
          number: c.number, statement: c.statement, referenceSolution: c.solution,
        }))) }],
        maxTokens: 14000,
      });
      candidates = parseProfileBatch(profileReply, candidates);
      const profiled = candidates.filter((c) => c.profile).length;
      if (profiled < candidates.length) warnings.push(`Profiles were produced for ${profiled} of ${candidates.length} exercises. Unprofiled items remain usable, but their cross-book difficulty is unknown.`);
    } catch (e) {
      warnings.push(`Automatic profiling failed (${(e as Error).message}). The exercises can still be imported with their original section-local difficulty estimates.`);
    }

    const { fresh, duplicates } = splitDuplicates(candidates, this.deps.existingNumbers(book));
    if (duplicates.length) warnings.push(`${duplicates.length} exercises are already in your library for this book and were left out.`);
    const withoutSolution = fresh.filter((c) => !c.solution).length;
    if (withoutSolution) warnings.push(`${withoutSolution} have no solution, so they can only be self-graded.`);
    const figures = fresh.filter((c) => c.hasFigure).length;
    if (figures) warnings.push(`${figures} depend on a figure that was not transcribed. Check or remove them.`);
    return { book, section, candidates: fresh, warnings, matchedAnswers: matched, skippedDuplicates: duplicates.length };
  }
}
