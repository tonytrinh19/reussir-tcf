# Réussir le TCF

Daily practice for the TCF Canada, run on your own computer.

## Requirements

- [Node.js](https://nodejs.org) 22.13 or newer (the server uses Node's built-in SQLite; there's nothing to install).

## Start

```bash
npm start
```

Then open http://localhost:4173.

## Automatic OpenAI reviews and examples

For automatic writing reviews and missing vocabulary examples, start the local server with an OpenAI API key set in `OPENAI_API_KEY`. The server uses `gpt-4.1-mini` by default; set `OPENAI_MODEL` to choose another Responses API model. API usage is billed separately from a ChatGPT subscription. Restart the server after changing these variables.

Saving a writing task sends its prompt and text for evaluation and attaches the response to the saved entry. New vocabulary cards with fewer than two examples request the missing French and English lines. Your existing copy and manual review options remain available. Without a key, saving still works and automatic requests are skipped.

Your progress is saved in `data/tcf.sqlite`, separately from the claude.ai version of the site. To bring your claude.ai progress here, download a backup in Progrès → Sauvegarde on claude.ai, then import it in the same place here.

## Reading exam papers

Open **Compréhension → Compréhension écrite → Examen blanc** and choose a paper from **Collection Việt–Pháp**. The collection contains 32 timed papers with 39 questions each. You can resume an unfinished paper and review your answers against its reference key after handing it in.

The transcriptions in `site/reading-papers/` follow the source files numbered 1–32. The two mislettered questions (12/8 and 20/12) use the original choice order. Matching questions elsewhere in the collection supply the repeated prompt in 11/14 and duplicated choices in 14/12, 15/29, 21/37 and 23/38. In 23/12, an editorial distractor replaces a second copy of the keyed answer. All reference answer letters are retained.

## Listening, speaking and writing annales

Open **Annales** in the navigation for 24 listening papers, 25 speaking collections and 61 writing PDFs. Speaking and writing subjects remain browsable original PDFs, including the model answers present in the sources. Documents open in the built-in PDF reader, with page controls and a text view. Files download only when you choose “Télécharger le PDF”; browsing subjects does not invoke the browser’s native PDF handler.

Listening review lets you jump between all 39 questions, replay the recording, inspect its picture, and independently reveal the transcript or reference answer. The supplied transcription PDF is unordered: passages are matched against locally recognized audio, with explicitly labelled automatic transcripts when no reliable source match is found. These aids may contain transcription errors; the original recording and PDF remain available.

Twenty listening papers also appear in **Compréhension → Compréhension orale → Examen blanc**, with saved progress and answer review. Their timers follow the supplied recordings plus reading/answer pauses, so some exceed the official 35-minute format. Free review includes all available papers, including incomplete ones:

- Test 20 lacks recordings 4 and 18; Test 27 lacks recording 2. Tests 21 and 28 had no files.
- Test 4 has no reference answer key; Test 3 question 15 has the ambiguous key “BC”. These answers are left unknown, and these four papers are excluded from scored exams.

The collection lives in `site/exam-sources/`: original PDFs, extracted pictures, question JSON and deduplicated AAC recordings (approximately 425 MB total). Existing learning progress and the database schema are unchanged. Run `npm run check` to validate the content and asset references.

## Writing mock exams from PDFs

In **Écrit → Examen blanc**, use **Sujets de tes PDF** to select one of 177 complete three-task exams, or choose **Composer mon examen avec les sujets PDF** to pick each task separately from 631 available prompts. The original built-in subject selection remains available.

The 60-minute timer, word counts, draft saving, resume, submission and correction flows work as before. Both Tâche 3 documents are shown. Saved attempts keep the exact prompts, source references and exam title, and link back to the original PDF after submission. Model corrections are excluded from the question bank.

`site/exam-sources/writing.json` contains the extracted subjects, complete combinations and source gaps. Older monthly files list independent task choices; these are offered individually without inventing original combinations. Thirteen incomplete sections remain in the source PDFs rather than becoming incomplete timed exams. Repeated topics across different PDFs retain their source references.

To regenerate the collection, run `python3 tools/import_writing_papers.py` with `pdfplumber` installed, then `node tools/check_writing_papers.js`. The importer normalizes Unicode ligatures and known PDF font mappings for “ff”; other source wording is retained. June/July 2023 combinations have no printed numbers and are numbered by their order in the PDF.

## Finding past results

**Mes résultats** is visible in reading, listening and writing; grammar links directly to its own results. The page also lives at **Progrès → Historique**. Search by subject or date (with or without accents), filter by skill and exercise/exam, or switch to **À reprendre** for unfinished work.

Each writing mock appears as one exam with all three task scores. Open a result to review the saved answers, then return with the same search and filters. Grouping is display-only: existing writing records, grading, charts and learning progress remain unchanged. Run `node tools/check_results.js` for the results-model regression checks.

## Lighter daily coach plan

From 16 November 2026, the daily plan removes one structured block while retaining the easy reading/listening. The omitted subjects alternate over two weeks so Phase 3 still covers reading, listening, all three writing tasks and its grammar topics. Full mock lengths and their correction time are preserved; on mock-only days the card block is the one removed. Phase 5's single optional dress rehearsal is unchanged.

Anything already started or completed is kept. For the current partially completed day, another untouched block is removed if possible. Once you start or tick a block, the retained original slot IDs are saved in `days.planSlots`; this prevents existing checks and minutes from shifting to a different task. Earlier days and completed legacy days retain their original plan.

New coached reading/listening sessions require one set plus reviewing mistakes. Passing no longer adds a required stretch set. Existing sessions that have already started keep their original parts. Extra practice remains available on the practice pages. Estimates still reflect personal pace, so full mock days can remain longer than ordinary days.

`node tools/check_coach.js` covers the two-week rotation, preserved historical progress and the single-set rule.

## Options

```bash
PORT=5000 npm start                  # another port
TCF_DB=/path/to/file.sqlite npm start   # another database file
```
