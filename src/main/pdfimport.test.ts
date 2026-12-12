import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { matchAnswers, normalizeNumber, parseAnswers, parseProblems, splitDuplicates, validateRange } from '../core/importer';
import { openDb, Store } from './db';
import type { LlmFn, LlmRequest } from './llm';
import { PdfImporter, pageCountOf, slicePdf } from './pdfimport';
import { Trainer } from './trainer';

async function makePdf(pages: number): Promise<Uint8Array> {
  const d = await PDFDocument.create();
  for (let i = 0; i < pages; i++) d.addPage([200, 200]).drawText(`page ${i + 1}`);
  return d.save();
}

const prob = (n: string, extra: object = {}) => ({ number: n, statement: `Prove $${n}$.`, techniques: ['subgroup_test'], difficulty: 2, has_figure: false, solution: null, ...extra });

describe('parseProblems', () => {
  it('accepts a good reply, filters unknown techniques, clamps difficulty, drops junk and repeats', () => {
    const r = parseProblems(
      'Sure:\n' + JSON.stringify({ problems: [
        prob('1', { techniques: ['subgroup_test', 'made_up', 'sylow', 'normality'], difficulty: 9 }),
        prob('1.'),
        prob('2', { statement: '  ' }),
        { statement: 'no number' },
        prob('3', { difficulty: 'x', has_figure: true, solution: ' proof ' }),
      ] }),
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.candidates.map((c) => c.number)).toEqual(['1', '3']);
    expect(r.value.dropped).toBe(3);
    expect(r.value.candidates[0].techniques).toEqual(['subgroup_test', 'sylow']);
    expect(r.value.candidates[0].difficulty).toBe(5);
    expect(r.value.candidates[1]).toMatchObject({ difficulty: 2, hasFigure: true, solution: 'proof' });
  });
  it('rejects unreadable replies', () => {
    expect(parseProblems('no json').ok).toBe(false);
    expect(parseProblems('{"problems":[{"number":"1"').ok).toBe(false);
    expect(parseProblems('{"nope":1}').ok).toBe(false);
  });
});

describe('answers', () => {
  it('matches numbers loosely and keeps a printed solution over an answers-page one', () => {
    expect(normalizeNumber(' Exercise 2.3. ')).toBe('2.3');
    expect(normalizeNumber('Ex. 7:')).toBe('7');
    const cands = [
      { number: '2.3', statement: 's', solution: null, techniques: ['sylow'], difficulty: 2, hasFigure: false, solutionFromAnswers: false },
      { number: '4', statement: 's', solution: 'own', techniques: ['sylow'], difficulty: 2, hasFigure: false, solutionFromAnswers: false },
      { number: '5', statement: 's', solution: null, techniques: ['sylow'], difficulty: 2, hasFigure: false, solutionFromAnswers: false },
    ];
    const a = parseAnswers(JSON.stringify({ answers: [{ number: '2.3.', solution: 'A' }, { number: 4, solution: 'B' }, { number: '9', solution: '' }] }));
    expect(a.ok).toBe(true);
    if (!a.ok) return;
    const m = matchAnswers(cands, a.value);
    expect(m.matched).toBe(1);
    expect(m.candidates[0]).toMatchObject({ solution: 'A', solutionFromAnswers: true });
    expect(m.candidates[1].solution).toBe('own');
    expect(m.candidates[2].solution).toBeNull();
  });
  it('splits out duplicates by normalized number', () => {
    const r = splitDuplicates([{ number: '1.' }, { number: '2' }], ['1']);
    expect(r.fresh.map((x) => x.number)).toEqual(['2']);
    expect(r.duplicates.length).toBe(1);
  });
});

describe('page ranges', () => {
  it('validates the range and enforces the per-import cap', () => {
    expect(validateRange({ from: 1, to: 5 }, 10, 'x')).toBeNull();
    expect(validateRange({ from: 0, to: 5 }, 10, 'x')).toMatch(/not valid/);
    expect(validateRange({ from: 5, to: 4 }, 10, 'x')).toMatch(/not valid/);
    expect(validateRange({ from: 1, to: 11 }, 10, 'x')).toMatch(/only 10 pages/);
    expect(validateRange({ from: 1.5, to: 3 }, 10, 'x')).toMatch(/whole/);
    expect(validateRange({ from: 1, to: 26 }, 100, 'x')).toMatch(/at most 25/);
  });
  it('slices exactly the requested pages out of a real PDF', async () => {
    const bytes = await makePdf(8);
    expect(await pageCountOf(bytes)).toBe(8);
    const sliced = await slicePdf(bytes, { from: 3, to: 5 });
    expect(await pageCountOf(Buffer.from(sliced, 'base64'))).toBe(3);
  });
});

function setup(replies: { problems?: () => string; answers?: () => string } = {}, opts: { key?: boolean; pages?: number } = {}) {
  const store = new Store(openDb(':memory:'));
  const calls: LlmRequest[] = [];
  const llm: LlmFn = async (req) => {
    calls.push(req);
    if (req.system.includes('answers, hints')) return (replies.answers ?? (() => '{"answers":[]}'))();
    return (replies.problems ?? (() => JSON.stringify({ problems: [prob('1'), prob('2')] })))();
  };
  let pdf: Uint8Array;
  const importer = new PdfImporter({
    llm,
    hasApiKey: () => opts.key ?? true,
    choosePdf: async () => '/books/Artin.pdf',
    readFile: async () => pdf,
    existingNumbers: (book) => store.allProblems().filter((p) => p.book === book).map((p) => p.number),
  });
  const trainer = new Trainer({ store, llm, hasApiKey: () => opts.key ?? true, importer });
  return { importer, trainer, store, calls, init: async () => { pdf = await makePdf(opts.pages ?? 30); } };
}

describe('PdfImporter', () => {
  it('requires a picked PDF, a key, a book name and a valid range', async () => {
    const h = setup();
    await h.init();
    await expect(h.importer.preview({ book: 'A', from: 1, to: 2 })).rejects.toThrow(/Choose a PDF/);
    expect(await h.importer.pickPdf()).toEqual({ name: 'Artin.pdf', pages: 30 });
    await expect(h.importer.preview({ book: ' ', from: 1, to: 2 })).rejects.toThrow(/book name/);
    await expect(h.importer.preview({ book: 'A', from: 1, to: 40 })).rejects.toThrow(/only 30/);
    await expect(h.importer.preview({ book: 'A', from: 1, to: 2, answersFrom: 28, answersTo: 99 })).rejects.toThrow(/Answer pages/);
    const nokey = setup({}, { key: false });
    await nokey.init();
    await nokey.importer.pickPdf();
    await expect(nokey.importer.preview({ book: 'A', from: 1, to: 2 })).rejects.toThrow(/API key/);
    expect(nokey.calls.length).toBe(0);
  });
  it('sends only the chosen pages as a PDF document block', async () => {
    const h = setup();
    await h.init();
    await h.importer.pickPdf();
    await h.importer.preview({ book: 'A', from: 4, to: 6 });
    const content = h.calls[0].messages[0].content as any[];
    expect(content[0].type).toBe('document');
    expect(content[0].source.media_type).toBe('application/pdf');
    expect(await pageCountOf(Buffer.from(content[0].source.data, 'base64'))).toBe(3);
  });
  it('matches answers from the answers pages and warns about gaps', async () => {
    const h = setup({
      problems: () => JSON.stringify({ problems: [prob('1'), prob('2', { has_figure: true }), prob('3')] }),
      answers: () => JSON.stringify({ answers: [{ number: '1', solution: 'S1' }, { number: '3', solution: 'S3' }] }),
    });
    await h.init();
    await h.importer.pickPdf();
    const p = await h.importer.preview({ book: 'A', from: 1, to: 2, answersFrom: 28, answersTo: 30 });
    expect(p.matchedAnswers).toBe(2);
    expect(p.candidates.find((c) => c.number === '1')!.solution).toBe('S1');
    expect(p.warnings.join(' ')).toMatch(/1 have no solution/);
    expect(p.warnings.join(' ')).toMatch(/figure/);
  });
  it('still returns the problems when the answers cannot be read', async () => {
    const h = setup({ answers: () => 'garbage' });
    await h.init();
    await h.importer.pickPdf();
    const p = await h.importer.preview({ book: 'A', from: 1, to: 2, answersFrom: 28, answersTo: 30 });
    expect(p.candidates.length).toBe(2);
    expect(p.warnings.join(' ')).toMatch(/answers could not be read/);
  });
  it('fails clearly on an unreadable extraction or an empty page range', async () => {
    const bad = setup({ problems: () => '{"problems":[{"number":"1"' });
    await bad.init();
    await bad.importer.pickPdf();
    await expect(bad.importer.preview({ book: 'A', from: 1, to: 2 })).rejects.toThrow(/smaller page range/);
    const empty = setup({ problems: () => '{"problems":[]}' });
    await empty.init();
    await empty.importer.pickPdf();
    await expect(empty.importer.preview({ book: 'A', from: 1, to: 2 })).rejects.toThrow(/No exercises/);
  });
  it('caps one import at 40 problems', async () => {
    const many = setup({ problems: () => JSON.stringify({ problems: Array.from({ length: 55 }, (_, i) => prob(String(i + 1))) }) });
    await many.init();
    await many.importer.pickPdf();
    const p = await many.importer.preview({ book: 'A', from: 1, to: 2 });
    expect(p.candidates.length).toBe(40);
    expect(p.warnings.join(' ')).toMatch(/only the first 40/);
  });
  it('leaves out problems already in the library for that book', async () => {
    const h = setup();
    await h.init();
    await h.trainer.addProblem({ book: 'A', number: '1', statement: 'x', solution: null, techniques: ['sylow'], difficulty: 1 });
    await h.importer.pickPdf();
    const p = await h.importer.preview({ book: 'A', from: 1, to: 2 });
    expect(p.candidates.map((c) => c.number)).toEqual(['2']);
    expect(p.skippedDuplicates).toBe(1);
  });
  it('rejects a file that is not a PDF', async () => {
    const h = setup();
    const importer = new PdfImporter({ llm: async () => '', hasApiKey: () => true, choosePdf: async () => '/x/notes.pdf', readFile: async () => new TextEncoder().encode('not a pdf'), existingNumbers: () => [] });
    await expect(importer.pickPdf()).rejects.toThrow(/readable PDF/);
    const cancelled = new PdfImporter({ llm: async () => '', hasApiKey: () => true, choosePdf: async () => null, readFile: async () => new Uint8Array(), existingNumbers: () => [] });
    expect(await cancelled.pickPdf()).toBeNull();
    void h;
  });
});

describe('commitImport', () => {
  const item = (n: string, over: object = {}) => ({ book: 'A', number: n, statement: `st ${n}`, solution: null as string | null, techniques: ['sylow'], difficulty: 3, ...over });
  it('adds problems with trust from the solution, skips duplicates, and is all-or-nothing on bad input', async () => {
    const h = setup();
    const r = await h.trainer.commitImport('A', [item('1', { solution: 'proof' }), item('2'), item('2')]);
    expect(r).toMatchObject({ added: 2, skipped: 1, sliceId: expect.any(String), sliceStatus: 'active' });
    const list = await h.trainer.listProblems();
    expect(list.find((p) => p.number === '1')!.trust).toBe('book');
    expect(list.find((p) => p.number === '2')!.trust).toBe('none');
    expect(await h.trainer.commitImport('A', [item('1'), item('9')])).toMatchObject({ added: 1, skipped: 1, sliceId: r.sliceId, sliceStatus: 'active' });
    await expect(h.trainer.commitImport('A', [item('10'), item('11', { techniques: [] })])).rejects.toThrow(/technique/);
    expect((await h.trainer.listProblems()).some((p) => p.number === '10')).toBe(false);
    await expect(h.trainer.commitImport('A', [])).rejects.toThrow(/Nothing/);
    await expect(h.trainer.commitImport(' ', [item('1')])).rejects.toThrow(/Book/);
    await expect(h.trainer.commitImport('A', Array.from({ length: 41 }, (_, i) => item(`n${i}`)))).rejects.toThrow(/At most 40/);
  });
});
