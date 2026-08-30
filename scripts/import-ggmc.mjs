import { createClient } from '@supabase/supabase-js';
import * as cheerio from 'cheerio';
import 'dotenv/config';
import fs from 'fs';
import { PDFParse } from 'pdf-parse';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseKey =
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('Supabase URL or publishable key is missing.');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

const GAZETTES_PAGE =
  'https://www.ggmc.gov.gy/gazettes/';

let PDF_URL = null;
let PUBLICATION_DATE = null;


const TEMP_FILE = './scripts/ggmc-test.pdf';
const TEXT_FILE = './scripts/ggmc-extracted.txt';

/*
  =========================================================
  DOWNLOAD PDF
  =========================================================
*/
async function fetchWithRetry(
  url,
  options = {},
  maxAttempts = 4
) {
  let lastError;

  for (
    let attempt = 1;
    attempt <= maxAttempts;
    attempt++
  ) {
    try {
      console.log(
        `Connection attempt ${attempt} of ${maxAttempts}...`
      );

      const response = await fetch(
        url,
        options
      );

      if (!response.ok) {
        throw new Error(
          `HTTP ${response.status}: ${response.statusText}`
        );
      }

      return response;
    } catch (error) {
      lastError = error;

      console.log(
        `Connection attempt ${attempt} failed.`
      );

      if (attempt < maxAttempts) {
        const waitTime =
          attempt * 3000;

        console.log(
          `Waiting ${waitTime / 1000} seconds before retrying...`
        );

        await new Promise(
          resolve =>
            setTimeout(
              resolve,
              waitTime
            )
        );
      }
    }
  }

  throw new Error(
    `GGMC connection failed after ${maxAttempts} attempts: ${
      lastError?.message ||
      'Unknown connection error'
    }`
  );
}
async function findRecentGazettes() {
  console.log(
    'Checking GGMC for recent Mines Gazettes...'
  );

  const response = await fetchWithRetry(
    GAZETTES_PAGE
  );

  if (!response.ok) {
    throw new Error(
      `Could not load GGMC Gazettes page: ${response.status}`
    );
  }

  const html = await response.text();
  const $ = cheerio.load(html);

  const gazettes = [];

  const today = new Date();

  const cutoffDate = new Date(
    today.getFullYear(),
    today.getMonth() - 2,
    1
  );

  $('a').each((index, element) => {
    const url =
      $(element).attr('href');

    if (!url) {
      return;
    }

    if (
      !/\/Mines[-_]/i.test(url) ||
      !url
        .toLowerCase()
        .endsWith('.pdf')
    ) {
      return;
    }

    const filename =
      url.split('/').pop();

    let date = null;

    /*
      Newer format:
      Mines-4th-July-2026.pdf
    */
    let match =
      filename.match(
        /Mines-(\d+)(?:st|nd|rd|th)-([A-Za-z]+)-(\d{4})\.pdf/i
      );

    if (match) {
      const day = match[1];
      const month = match[2];
      const year = match[3];

      date = new Date(
        `${month} ${day}, ${year}`
      );
    }

    /*
      Older format:
      Mines_1727-Aug-2-2025.pdf
    */
    if (!date) {
      match =
        filename.match(
          /Mines_\d+-([A-Za-z]+)-(\d+)-(\d{4})\.pdf/i
        );

      if (match) {
        const month = match[1];
        const day = match[2];
        const year = match[3];

        date = new Date(
          `${month} ${day}, ${year}`
        );
      }
    }

    if (
      !date ||
      !Number.isFinite(
        date.getTime()
      )
    ) {
      return;
    }

    if (
      date < cutoffDate ||
      date > today
    ) {
      return;
    }

    gazettes.push({
      url,
      date,
      publicationDate:
        date
          .toISOString()
          .slice(0, 10),
    });
  });

  gazettes.sort(
    (a, b) =>
      a.date - b.date
  );

  if (
    gazettes.length === 0
  ) {
    throw new Error(
      'No Mines Gazettes were found in the recent three-month window.'
    );
  }

  console.log(
    `Recent Gazettes found: ${gazettes.length}`
  );

  for (
    const gazette of gazettes
  ) {
    console.log(
      `${gazette.publicationDate} | ${gazette.url}`
    );
  }

  return gazettes;
}

 
async function downloadPdf() {
  console.log('Downloading GGMC Mines Gazette...');

  const response = await fetchWithRetry(PDF_URL);

  if (!response.ok) {
    throw new Error(
      `PDF download failed: ${response.status} ${response.statusText}`
    );
  }

  const arrayBuffer = await response.arrayBuffer();

  fs.writeFileSync(
    TEMP_FILE,
    Buffer.from(arrayBuffer)
  );

  console.log('PDF downloaded successfully.');
}

/*
  =========================================================
  EXTRACT PDF TEXT
  =========================================================
*/

async function extractPdfText() {
  console.log('Extracting Gazette text...');

  const pdfBuffer = fs.readFileSync(TEMP_FILE);

  const parser = new PDFParse({
    data: pdfBuffer,
  });

  try {
    const result = await parser.getText();

    fs.writeFileSync(
      TEXT_FILE,
      result.text
    );

    console.log(
      'PDF text extracted successfully.'
    );

    console.log(
      `Characters extracted: ${result.text.length}`
    );

    return result.text;
  } finally {
    await parser.destroy();
  }
}

/*
  =========================================================
  BASIC CLEANING
  =========================================================
*/

function cleanText(value) {
  if (!value) return null;

  return value
    .replace(/\r/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function cleanSingleLine(value) {
  if (!value) return null;

  return value
    .replace(/\r/g, ' ')
    .replace(/\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanName(value) {
  if (!value) return null;

  return cleanSingleLine(value)
    .replace(/^#+\s*/, '')
    .replace(/^[•*-]+\s*/, '')
    .trim();
}

/*
  =========================================================
  NORMALIZE FILE REFERENCES

  Example:
  B-1005/000/21
  becomes:
  B-1005/000/2021
  =========================================================
*/

function normalizeFileReference(value) {
  if (!value) return null;

  let reference = cleanSingleLine(value)
    .replace(/\s+/g, '')
    .toUpperCase();

  const match = reference.match(
    /^(.*\/)(\d{2})$/
  );

  if (match) {
    const year = Number(match[2]);

    const fullYear =
      year <= 50
        ? `20${match[2]}`
        : `19${match[2]}`;

    reference =
      `${match[1]}${fullYear}`;
  }

  return reference;
}

/*
  =========================================================
  SPLIT GAZETTE INTO GGMC SECTIONS
  =========================================================
*/

function splitIntoSections(fullText) {
  const marker =
    'GUYANA GEOLOGY AND MINES COMMISSION';

  return fullText
    .split(marker)
    .slice(1)
    .map((section) => cleanText(section))
    .filter(Boolean);
}

/*
  =========================================================
  DETECT RELEVANT MINING NOTICES
  =========================================================
*/

function isMiningNotice(section) {
  return (
    /NOTICE\s+OF\s+INTENTION/i.test(section) ||
    /Recall\s+of\s+Publication/i.test(section)
  );
}

/*
  =========================================================
  EXTRACT NOTICE HEADING
  =========================================================
*/

function extractNoticeHeading(section) {
  if (/Recall\s+of\s+Publication/i.test(section)) {
    return 'Recall of Publication';
  }

  const lines = section
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  const startIndex =
    lines.findIndex((line) =>
      /^NOTICE OF INTENTION/i.test(line)
    );

  if (startIndex === -1) {
    return null;
  }

  const headingLines = [];

  for (
    let i = startIndex;
    i < lines.length &&
    i < startIndex + 4;
    i++
  ) {
    const line = lines[i];

    if (/^Notice is hereby/i.test(line)) {
      break;
    }

    headingLines.push(line);

    if (/\)$/i.test(line)) {
      break;
    }
  }

  return cleanSingleLine(
    headingLines.join(' ')
  );
}

/*
  =========================================================
  EXTRACT FILE REFERENCE
  =========================================================
*/

function extractFileReference(section) {
  const match = section.match(
    /GS\d+\s*:\s*([A-Z0-9/-]+)/i
  );

  if (!match) {
    return null;
  }

  return normalizeFileReference(
    match[1]
  );
}

/*
  =========================================================
  DETERMINE ACTION
  =========================================================
*/

function extractAction(heading, section) {
  if (
    /Recall\s+of\s+Publication/i.test(
      heading || ''
    ) ||
    /is\s+hereby\s+recalled/i.test(section)
  ) {
    return 'Recall';
  }

  if (/RELINQUISH/i.test(heading || '')) {
    return 'Relinquishment';
  }

  if (/TRANSFER/i.test(heading || '')) {
    return 'Transfer';
  }

  if (/GRANT/i.test(heading || '')) {
    return 'Grant';
  }

  if (/CANCEL/i.test(heading || '')) {
    return 'Cancellation';
  }

  if (/AMEND/i.test(heading || '')) {
    return 'Amendment';
  }

  return 'Other';
}

/*
  =========================================================
  EXTRACT PERMIT TYPE
  =========================================================
*/

function extractPermitType(
  heading,
  section
) {
  const combined =
    `${heading || ''} ${section}`;

  if (
    /PROSPECTING\s+LICEN[CS]E/i.test(
      combined
    )
  ) {
    return /LARGE\s+SCALE/i.test(combined)
      ? 'Prospecting Licence - Large Scale'
      : 'Prospecting Licence';
  }

  if (
    /PROSPECTING\s+PERMIT/i.test(combined)
  ) {
    return /MEDIUM\s+SCALE/i.test(combined)
      ? 'Prospecting Permit - Medium Scale'
      : 'Prospecting Permit';
  }

  if (/MINING\s+PERMIT/i.test(combined)) {
    return /MEDIUM\s+SCALE/i.test(combined)
      ? 'Mining Permit - Medium Scale'
      : 'Mining Permit';
  }

  return null;
}

/*
  =========================================================
  EXTRACT LICENCE OR PERMIT NUMBER
  =========================================================
*/

function extractLicenceNumber(section) {
  const patterns = [
    /Prospecting\s+Permit\s*\(([^)]+)\)/i,
    /Prospecting\s+License\s*\(([^)]+)\)/i,
    /Prospecting\s+Licence\s*\(([^)]+)\)/i,
    /Mining\s+Permit\s+No\.?\s*([A-Z0-9/-]+)/i,
    /Mining\s+Permit\s*\(([^)]+)\)/i,
  ];

  for (const pattern of patterns) {
    const match = section.match(pattern);

    if (match) {
      return cleanSingleLine(
        match[1]
      );
    }
  }

  return null;
}

/*
  =========================================================
  EXTRACT STANDARD PERSON OR COMPANY
  =========================================================
*/

function extractPersonOrCompany(
  section,
  action
) {
  let match = null;

  // GRANT
  if (action === 'Grant') {
    match = section.match(
      /Intention\s+to\s+Grant\s+to\s+([\s\S]*?)\s+whose\s+address\s+is/i
    );
  }

  // TRANSFER
  // Example:
  // "that Alfred Mekdeci and Shahabudeen Ahmad
  // whose addresses are..."
  if (!match && action === 'Transfer') {
  match = section.match(
   /Mining\s+Act\s+1989,\s+that\s+([\s\S]*?)\s+whose\s+address(?:es)?\s+(?:are|is)/i
  );
}

  // RELINQUISHMENT
  // Example:
  // "General Information that Ronaldo...
  // and Andron... of Lot..."
  if (!match && action === 'Relinquishment') {
    match = section.match(
      /General\s+Information\s+that\s+([\s\S]*?)\s+of\s+Lot\s+/i
    );
  }

  // Existing general format
  if (!match) {
    match = section.match(
      /General\s+Information\s+that\s+([\s\S]*?)\s+whose\s+address\s+is/i
    );
  }

  // Existing grant format
  if (!match) {
    match = section.match(
      /Grant\s+to\s+([\s\S]*?)\s+whose\s+address\s+is/i
    );
  }

  return match
    ? cleanName(match[1])
    : null;
}

/*
  =========================================================
  EXTRACT RECALL PARTIES

  Example:

  Intention to transfer Mining Permit No. 006/2025 from
  Andrew Murray of ...
  to Paulo Fernanado Ceresoli of Lot ...
  =========================================================
*/

function extractRecallParties(section) {
  let fromPerson = null;
  let toPerson = null;

  const fromMatch = section.match(
   /Mining\s+Act\s+1989,\s+that\s+([\s\S]*?)\s+whose\s+address(?:es)?\s+(?:are|is)/i
  );

  if (fromMatch) {
    fromPerson =
      cleanName(fromMatch[1]);
  }

  /*
    Start looking for the recipient only AFTER the
    "from [person]" portion. This prevents the parser
    from mistaking "Intention to transfer" for the
    actual recipient.
  */

  let recipientSearchText = section;

  if (fromMatch) {
    const fromPosition =
      section.indexOf(fromMatch[0]);

    if (fromPosition >= 0) {
      recipientSearchText =
        section.slice(
          fromPosition +
          fromMatch[0].length
        );
    }
  }

  const toMatch =
    recipientSearchText.match(
      /\bto\s+([A-Za-z][A-Za-z .'-]+?)\s+of\s+Lot\s+\d+/i
    );

  if (toMatch) {
    toPerson =
      cleanName(toMatch[1]);
  }

  return {
    fromPerson,
    toPerson,
  };
}

/*
  =========================================================
  EXTRACT MINING DISTRICT
  =========================================================
*/

function extractMiningDistrict(section) {
  let match = section.match(
    /located\s+in\s+the\s+([\s\S]*?Mining\s+District\s+No\.\s*\d+)/i
  );

  if (!match) {
    match = section.match(
      /in\s+the\s+([A-Za-z]+\s+Mining\s+District\s+No\.\s*\d+)/i
    );
  }

  return match
    ? cleanSingleLine(match[1])
    : null;
}

/*
  =========================================================
  EXTRACT COMMODITY
  =========================================================
*/

function extractCommodity(section) {
  const match = section.match(
    /to\s+mine\s+for\s+([\s\S]*?)\s+(?:over|in)\s+the\s+/i
  );

  if (match) {
    return cleanSingleLine(
      match[1]
    );
  }

  if (
    /Gold\s+and\s+Precious\s+Stones/i.test(
      section
    )
  ) {
    return 'Gold and Precious Stones';
  }

  if (/\bGold\b/i.test(section)) {
    return 'Gold';
  }

  return null;
}

/*
  =========================================================
  CREATE TITLE
  =========================================================
*/

function createTitle(
  action,
  permitType
) {
  if (action === 'Recall') {
    return 'Recall of Publication';
  }

  if (action && permitType) {
    return `${action} - ${permitType}`;
  }

  if (permitType) {
    return permitType;
  }

  return 'GGMC Mining Notice';
}

/*
  =========================================================
  PARSE ALL NOTICES
  =========================================================
*/

function parseNotices(fullText) {
  const sections =
    splitIntoSections(fullText);

  const miningSections =
    sections.filter(isMiningNotice);

  console.log(
    `GGMC sections found: ${sections.length}`
  );

  console.log(
    `Mining notices found: ${miningSections.length}`
  );

  return miningSections.map(
    (section, index) => {
      const heading =
        extractNoticeHeading(section);

      const action =
        extractAction(
          heading,
          section
        );

      const permitType =
        extractPermitType(
          heading,
          section
        );

      const fileReference =
        extractFileReference(section);

      let personOrCompany =
        extractPersonOrCompany(
          section,
          action
        );

      let recallFrom = null;
      let recallTo = null;

      if (action === 'Recall') {
        const parties =
          extractRecallParties(section);

        recallFrom =
          parties.fromPerson;

        recallTo =
          parties.toPerson;

        if (recallFrom && recallTo) {
          personOrCompany =
            `${recallFrom} → ${recallTo}`;
        } else if (recallFrom) {
          personOrCompany =
            recallFrom;
        }
      }

      const miningDistrict =
        extractMiningDistrict(section);

      const commodity =
        extractCommodity(section);

      const licenceNumber =
        extractLicenceNumber(section);

      return {
        sequence: index + 1,

        notice_type: 'Mining',

        category:
          permitType || 'Mining',

        title:
          createTitle(
            action,
            permitType
          ),

        notice_text: section,

        person_or_company:
          personOrCompany,

        mining_district:
          miningDistrict,

        commodity,

        publication_date:
          PUBLICATION_DATE,

        source_url:
          PDF_URL,

        pdf_url:
          PDF_URL,

        licence_number:
          licenceNumber,

        file_reference:
          fileReference,

        permit_type:
          permitType,

        notice_action:
          action,

        recall_from:
          recallFrom,

        recall_to:
          recallTo,
      };
    }
  );
}

/*
  =========================================================
  SAVE PUBLICATION
  =========================================================
*/
async function publicationAlreadyImported() {
  const {
    data,
    error,
  } = await supabase
    .from('gazette_publications')
    .select('id, import_completed')
    .eq('source_url', PDF_URL)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return Boolean(
    data &&
    data.import_completed === true
  );
}
async function savePublication() {
  const {
    data: existing,
    error: existingError,
  } = await supabase
    .from('gazette_publications')
    .select('id')
    .eq('source_url', PDF_URL)
    .maybeSingle();

  if (existingError) {
    throw existingError;
  }

  if (existing) {
    console.log(
      'Gazette publication already exists.'
    );

    return existing.id;
  }

  const { data, error } =
    await supabase
      .from('gazette_publications')
      .insert({
    
         title: `GGMC Mines Gazette - ${PUBLICATION_DATE}`,

        publication_date:
          PUBLICATION_DATE,

        gazette_type:
          'Mines Gazette',

        source_url:
          PDF_URL,

        pdf_url:
          PDF_URL,
      })
      .select('id')
      .single();

  if (error) {
    throw error;
  }

  console.log(
    'Gazette publication saved.'
  );

  return data.id;
}

/*
  =========================================================
  FIND DUPLICATE
  =========================================================
*/

async function findExistingNotice(
  notice
) {
  const {
    data,
    error,
  } = await supabase
    .from('gazette_notices')
    .select(
      'id, file_reference, notice_text'
    )
    .eq(
      'publication_date',
      PUBLICATION_DATE
    );

  if (error) {
    throw error;
  }

  /*
    Normal notices:
    compare the GGMC file reference.
  */
  if (notice.file_reference) {
    const normalizedTarget =
      normalizeFileReference(
        notice.file_reference
      );

    return (
      data?.find((row) => {
        return (
          normalizeFileReference(
            row.file_reference
          ) === normalizedTarget
        );
      }) || null
    );
  }

  /*
    Notices without a normal GGMC file reference:
    compare the complete notice text instead.
  */
  const normalizeText = (text) =>
    String(text || '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();

  const targetText =
    normalizeText(
      notice.notice_text
    );

  if (!targetText) {
    return null;
  }

  return (
    data?.find((row) => {
      return (
        normalizeText(
          row.notice_text
        ) === targetText
      );
    }) || null
  );
}

/*
  =========================================================
  SAVE NOTICE
  =========================================================
*/

async function saveNotice(
  publicationId,
  notice
) {
  const existing =
    await findExistingNotice(
      notice
    );

  if (existing) {
    console.log(
      `Skipped duplicate: ${notice.file_reference}`
    );

    return 'skipped';
  }

  const {
    sequence,
    recall_from,
    recall_to,
    ...databaseNotice
  } = notice;

  const { error } =
    await supabase
      .from('gazette_notices')
      .insert({
        publication_id:
          publicationId,

        ...databaseNotice,
      });

  if (error) {
    throw error;
  }

  console.log(
    `Saved ${sequence}: ${
      notice.person_or_company ||
      notice.file_reference ||
      notice.title
    }`
  );

  return 'saved';
}

/*
  =========================================================
  RUN IMPORTER
  =========================================================
*/

async function runImporter() {
  try {
    console.log('');

    console.log(
      'Guyana Gazette GGMC Automatic Importer'
    );

    console.log(
      '--------------------------------'
    );

    const gazettes =
      await findRecentGazettes();

    let totalSaved = 0;
    let totalSkipped = 0;

    for (const gazette of gazettes) {
      console.log('');
      console.log(
        '================================'
      );

      console.log(
        `Processing Gazette: ${gazette.publicationDate}`
      );

      console.log(
        '================================'
      );

      PDF_URL = gazette.url;
      PUBLICATION_DATE =
        gazette.publicationDate;

        const alreadyImported =
  await publicationAlreadyImported();

if (alreadyImported) {
  console.log(
    `Already imported. Skipping ${PUBLICATION_DATE}.`
  );

  continue;
}

      await downloadPdf();

      const fullText =
        await extractPdfText();

      const notices =
        parseNotices(fullText);

      if (notices.length === 0) {
        console.log(
          'No mining notices detected. Skipping this Gazette.'
        );

        continue;
      }

      console.log('');
      console.log(
        'Notices detected:'
      );

      notices.forEach((notice) => {
        console.log(
          `${notice.sequence}. ${
            notice.person_or_company ||
            'Name not detected'
          } | ${
            notice.notice_action ||
            'Action not detected'
          } | ${
            notice.file_reference ||
            'No reference'
          }`
        );

        if (
          notice.notice_action ===
          'Recall'
        ) {
          console.log(
            `   FROM: ${
              notice.recall_from ||
              'Not detected'
            }`
          );

          console.log(
            `   TO: ${
              notice.recall_to ||
              'Not detected'
            }`
          );
        }
      });

      console.log('');

      const publicationId =
        await savePublication();

      let saved = 0;
      let skipped = 0;

      for (const notice of notices) {
        const result =
          await saveNotice(
            publicationId,
            notice
          );

        if (result === 'saved') {
          saved++;
        } else {
          skipped++;
        }
      }
const {
  error: completeError,
} = await supabase
  .from('gazette_publications')
  .update({
    import_completed: true,
  })
  .eq('id', publicationId);

if (completeError) {
  throw completeError;
}

console.log(
  'Gazette marked as fully imported.'
);
      totalSaved += saved;
      totalSkipped += skipped;

      console.log('');

      console.log(
        `Gazette ${PUBLICATION_DATE} complete.`
      );

      console.log(
        `New notices saved: ${saved}`
      );

      console.log(
        `Duplicates skipped: ${skipped}`
      );
    }

    console.log('');
    console.log(
      '--------------------------------'
    );

    console.log(
      'Recent Gazette scan completed.'
    );

    console.log(
      `Total new notices saved: ${totalSaved}`
    );

    console.log(
      `Total duplicates skipped: ${totalSkipped}`
    );

    console.log('');
  } catch (error) {
    console.error('');

    console.error(
      'Importer failed:'
    );

    console.error(error);

    process.exit(1);
  }
}

runImporter();