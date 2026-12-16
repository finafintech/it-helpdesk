import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import type {
  CustomerEffect,
  ImpactLevel,
  IncidentType,
  RelatedTeam,
  ReportStatus,
  ReputationImpact,
  SystemEffect,
} from './incident.types';

export interface IncidentDocumentData {
  reference: string;
  title: string;
  projectName: string;
  startedAt: string;
  endedAt: string | null;
  systemEffect: SystemEffect;
  customerEffect: CustomerEffect;
  reportStatus: ReportStatus;
  incidentTypes: IncidentType[];
  impactLevel: ImpactLevel;
  reputationImpacts: ReputationImpact[];
  hasCost: boolean;
  costAmount: number | null;
  notes: string | null;
  preventionNotes: string | null;
  impactAssessment: Record<string, { impact?: string; scope?: string }>;
  createdByName: string | null;
  createdAt: string;
  relatedTeams: RelatedTeam[];
  acknowledgements: string[];
}

const SYSTEM_LABELS: Record<SystemEffect, string> = {
  none: 'No impact',
  degraded: 'Degraded performance',
  partial_outage: 'Partial outage',
  full_outage: 'Full outage',
};

const CUSTOMER_LABELS: Record<CustomerEffect, string> = {
  none: 'No impact',
  minor: 'Minor',
  major: 'Major',
  critical: 'Critical',
};

const TEAM_LABELS: Record<RelatedTeam, string> = {
  finance: 'Finance',
  manager: 'Manager',
  accounting: 'Accounting',
  it: 'IT',
};

const STATUS_LABELS: Record<ReportStatus, string> = {
  draft: 'ສະບັບຮ່າງ',
  investigating: 'ກຳລັງສືບສວນ',
  closed: 'ປິດເຫດການແລ້ວ',
};

const INCIDENT_TYPE_LABELS: Record<IncidentType, string> = {
  operations: 'ປະຕິບັດການ',
  customer: 'ລູກຄ້າ',
  system: 'ລະບົບ',
  security: 'ຄວາມປອດໄພ',
  compliance: 'ບໍ່ປະຕິບັດຕາມລະບຽບ',
  accident: 'ອຸປະຕິເຫດ',
  external: 'ສິ່ງແວດລ້ອມພາຍນອກ',
  internal: 'ສິ່ງແວດລ້ອມພາຍໃນ',
  other: 'ອື່ນໆ',
};

const IMPACT_LEVEL_LABELS: Record<ImpactLevel, string> = {
  highest: 'ຮ້າຍແຮງທີ່ສຸດ',
  high: 'ສູງ',
  medium: 'ປານກາງ',
  low: 'ຕ່ຳ',
};

const REPUTATION_LABELS: Record<ReputationImpact, string> = {
  customer: 'ລູກຄ້າ',
  media: 'ສື່ມວນສົນ',
  partners: 'ຄູ່ຮ່ວມງານ',
  departments: 'ໜ່ວຍງານຕ່າງໆ',
  shareholders: 'ຜູ້ຖືຮຸ້ນ',
  employees: 'ພະນັກງານ',
  management: 'ຫົວໜ້າສາຍງານ',
  none: 'ບໍ່ກະທົບ',
};

function checklist<T extends string>(labels: Record<T, string>, selected: T[]): string {
  return (Object.keys(labels) as T[]).map((key) => `${mark(selected.includes(key))} ${labels[key]}`).join('  ');
}

const CHECKED = '☑';
const UNCHECKED = '☐';
const FONT_XML =
  '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Phetsarath OT" w:eastAsia="Times New Roman"/>';

function mark(checked: boolean): string {
  return checked ? CHECKED : UNCHECKED;
}

function normalizeFonts(xml: string): string {
  const withFonts = xml.replace(/<w:rFonts\b[^>]*\/>/g, FONT_XML);
  return withFonts
    .replace(/<w:rPr\b[^>]*>([\s\S]*?)<\/w:rPr>/g, (match, inner) =>
      inner.includes('<w:rFonts') ? match : match.replace(/<w:rPr\b[^>]*>/, (open) => `${open}${FONT_XML}`),
    )
    .replace(/<w:rPr\/>/g, `<w:rPr>${FONT_XML}</w:rPr>`);
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function formatTemplateDate(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return `${pad(date.getUTCDate())}/${pad(date.getUTCMonth() + 1)}/${date.getUTCFullYear()} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
}

function formatTemplateDateOnly(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return `${pad(date.getUTCDate())}/${pad(date.getUTCMonth() + 1)}/${date.getUTCFullYear()}`;
}

function formatAmount(amount: number): string {
  return new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount);
}

// Minimal ZIP reader/writer so the original DOCX template keeps its fonts, images and styling.
interface ZipEntry {
  name: string;
  method: number;
  crc: number;
  compressed: Buffer;
  uncompressedSize: number;
}

interface ZipOutput {
  name: string;
  method: number;
  crc: number;
  compressed: Buffer;
  uncompressedSize: number;
}

function readZip(buffer: Buffer): ZipEntry[] {
  let eocd = -1;
  for (let offset = buffer.length - 22; offset >= Math.max(0, buffer.length - 65557); offset -= 1) {
    if (buffer.readUInt32LE(offset) === 0x06054b50) {
      eocd = offset;
      break;
    }
  }
  if (eocd < 0) throw new Error('Invalid DOCX template');

  const count = buffer.readUInt16LE(eocd + 10);
  let offset = buffer.readUInt32LE(eocd + 16);
  const entries: ZipEntry[] = [];

  for (let index = 0; index < count; index += 1) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50) throw new Error('Invalid DOCX directory');
    const method = buffer.readUInt16LE(offset + 10);
    const crc = buffer.readUInt32LE(offset + 16);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const uncompressedSize = buffer.readUInt32LE(offset + 24);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const localOffset = buffer.readUInt32LE(offset + 42);
    const name = buffer.toString('utf8', offset + 46, offset + 46 + nameLength);

    const localNameLength = buffer.readUInt16LE(localOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const compressed = buffer.subarray(dataStart, dataStart + compressedSize);

    entries.push({ name, method, crc, compressed, uncompressedSize });
    offset += 46 + nameLength + extraLength + commentLength;
  }

  return entries;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let value = n;
    for (let k = 0; k < 8; k += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    table[n] = value >>> 0;
  }
  return table;
})();

function crc32(data: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function writeZip(entries: ZipOutput[]): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(entry.method, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(entry.crc, 14);
    local.writeUInt32LE(entry.compressed.length, 18);
    local.writeUInt32LE(entry.uncompressedSize, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    localParts.push(local, name, entry.compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(entry.method, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(entry.crc, 16);
    central.writeUInt32LE(entry.compressed.length, 20);
    central.writeUInt32LE(entry.uncompressedSize, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, name);

    offset += local.length + name.length + entry.compressed.length;
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...centralParts, end]);
}

const TEXT_PATTERN = /<w:t\b[^>]*>[\s\S]*?<\/w:t>/g;
const CELL_PATTERN = /<w:tc\b[^>]*>[\s\S]*?<\/w:tc>/g;
const ROW_PATTERN = /<w:tr\b[^>]*>[\s\S]*?<\/w:tr>/g;
const TABLE_PATTERN = /<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>/g;
const PARAGRAPH_PATTERN = /<w:p\b[^>]*>(?:(?!<\/w:p>)[\s\S])*?<\/w:p>/g;

// Template cells hold several empty list paragraphs (numbered/bulleted). Once the
// replacement text goes into the first paragraph, drop the rest so no stray
// bullets or "1. 2. 3." lines print in the export.
function dropEmptyParagraphs(cellXml: string): string {
  let kept = false;
  const trimmed = cellXml.replace(PARAGRAPH_PATTERN, (paragraph) => {
    if (kept) return '';
    if (!paragraph.includes('<w:t')) return paragraph;
    kept = true;
    return paragraph.replace(/<w:numPr>[\s\S]*?<\/w:numPr>/, '');
  });
  return kept ? trimmed : trimmed.replace('</w:tc>', '<w:p/></w:tc>');
}

function setCellText(cellXml: string, value: string): string {
  if (!cellXml.includes('<w:t')) {
    return cellXml.replace(
      '</w:tc>',
      `<w:p><w:r><w:t xml:space="preserve">${escapeXml(value)}</w:t></w:r></w:p></w:tc>`,
    );
  }

  let first = true;
  return dropEmptyParagraphs(
    cellXml.replace(TEXT_PATTERN, (match) => {
      const openTag = match.slice(0, match.indexOf('>') + 1);
      if (!first) return `${openTag}</w:t>`;
      first = false;
      const spaceTag = openTag.includes('xml:space') ? openTag : openTag.replace('<w:t', '<w:t xml:space="preserve"');
      return value
        .split('\n')
        .map((line, index) => `${index ? '<w:br/>' : ''}${spaceTag}${escapeXml(line)}</w:t>`)
        .join('');
    }),
  );
}

function setCellInRow(rowXml: string, cellIndex: number, value: string): string {
  let index = 0;
  return rowXml.replace(CELL_PATTERN, (cell) => {
    const current = index;
    index += 1;
    return current === cellIndex ? setCellText(cell, value) : cell;
  });
}

function setCellInTable(tableXml: string, rowIndex: number, cellIndex: number, value: string): string {
  let index = 0;
  return tableXml.replace(ROW_PATTERN, (row) => {
    const current = index;
    index += 1;
    return current === rowIndex ? setCellInRow(row, cellIndex, value) : row;
  });
}

function fillDocument(xml: string, data: IncidentDocumentData): string {
  const teams = data.relatedTeams.map((team) => TEAM_LABELS[team]).join(', ') || '—';
  const loss = data.hasCost && data.costAmount !== null ? formatAmount(data.costAmount) : 'N/A';
  const statusText = checklist(STATUS_LABELS, [data.reportStatus]);
  const incidentTypeText = checklist(INCIDENT_TYPE_LABELS, data.incidentTypes);
  const impactText = checklist(IMPACT_LEVEL_LABELS, [data.impactLevel]);
  const reputationText = checklist(REPUTATION_LABELS, data.reputationImpacts);
  const notes = data.notes || 'No control actions recorded.';
  const preventionNotes = data.preventionNotes || 'No prevention actions recorded.';
  const preparedBy = data.createdByName ?? '—';
  const area = (key: string, fallbackImpact: string, fallbackScope = 'N/A') => {
    const entry = data.impactAssessment?.[key];
    return { impact: entry?.impact || fallbackImpact, scope: entry?.scope || fallbackScope };
  };
  const customerImpact = area('customer', `Effect to customer: ${CUSTOMER_LABELS[data.customerEffect]}.`);
  const operationsImpact = area('operations', `Effect to system: ${SYSTEM_LABELS[data.systemEffect]}.`);
  const financeImpact = area(
    'finance',
    data.hasCost ? 'Loss cost recorded for this incident.' : 'No loss recorded.',
    loss,
  );
  const systemImpact = area('system', `Effect to system: ${SYSTEM_LABELS[data.systemEffect]}.`);
  const networkImpact = area('network', data.relatedTeams.includes('it') ? 'IT team involved.' : 'No impact.');
  const complianceImpact = area('compliance', 'No impact.');

  const replacements: Record<number, Record<string, string>> = {
    0: {
      '0:1': data.reference,
      '1:1': data.title,
      '2:1': statusText,
      '3:1': formatTemplateDate(data.createdAt),
      '4:1': preparedBy,
      '5:1': preparedBy,
      '6:1': incidentTypeText,
      '7:1': impactText,
      '8:1': reputationText,
    },
    1: {
      '0:1': formatTemplateDate(data.startedAt),
      '1:1': formatTemplateDate(data.endedAt),
      '2:1': data.projectName,
      '3:1': `${preparedBy} (helpdesk)`,
      '4:1': formatTemplateDateOnly(data.startedAt),
      '5:1': teams,
      '7:1': notes,
    },
    2: {
      '1:1': customerImpact.impact,
      '1:2': customerImpact.scope,
      '2:1': operationsImpact.impact,
      '2:2': operationsImpact.scope,
      '3:1': financeImpact.impact,
      '3:2': financeImpact.scope,
      '4:1': systemImpact.impact,
      '4:2': systemImpact.scope,
      '5:1': networkImpact.impact,
      '5:2': networkImpact.scope,
      '6:1': complianceImpact.impact,
      '6:2': complianceImpact.scope,
    },
    3: {
      '0:1': notes,
      '1:1': preventionNotes,
    },
    4: {
      '1:1': data.acknowledgements?.[0] ?? '',
      '3:1': data.acknowledgements?.[1] ?? '',
      '5:1': data.acknowledgements?.[2] ?? '',
      '7:1': data.acknowledgements?.[3] ?? '',
    },
  };

  let tableIndex = 0;
  return xml.replace(TABLE_PATTERN, (table) => {
    const mapping = replacements[tableIndex];
    tableIndex += 1;
    if (!mapping) return table;
    let result = table;
    for (const [position, value] of Object.entries(mapping)) {
      const [rowIndex, cellIndex] = position.split(':').map(Number);
      result = setCellInTable(result, rowIndex, cellIndex, value);
    }
    return result;
  });
}

let templateEntries: ZipEntry[] | undefined;

function storeEntry(output: ZipOutput[], name: string, transform: (xml: string) => string): void {
  const entry = output.find((item) => item.name === name);
  if (!entry) return;
  const xml = entry.method === 0 ? entry.compressed.toString('utf8') : inflateRawSync(entry.compressed).toString('utf8');
  const next = Buffer.from(transform(xml), 'utf8');
  entry.method = 0;
  entry.crc = crc32(next);
  entry.compressed = next;
  entry.uncompressedSize = next.length;
}

export function buildIncidentDocx(data: IncidentDocumentData): Buffer {
  templateEntries ??= readZip(readFileSync(join(__dirname, 'incident-template.docx')));
  const output: ZipOutput[] = templateEntries.map((entry) => ({
    name: entry.name,
    method: entry.method,
    crc: entry.crc,
    compressed: entry.compressed,
    uncompressedSize: entry.uncompressedSize,
  }));

  if (!output.some((entry) => entry.name === 'word/document.xml')) {
    throw new Error('DOCX template is missing word/document.xml');
  }

  storeEntry(output, 'word/document.xml', (xml) => {
    // Remove the template's review comments so sample notes never appear in an export.
    const withoutComments = xml
      .replace(/<w:commentRangeStart[^>]*\/>/g, '')
      .replace(/<w:commentRangeEnd[^>]*\/>/g, '')
      .replace(/<w:r\b[^>]*>(?:(?!<\/w:r>)[\s\S])*?<w:commentReference[^>]*\/>[\s\S]*?<\/w:r>/g, '');
    return normalizeFonts(fillDocument(withoutComments, data).replaceAll('\uf052', '☑'));
  });
  storeEntry(output, 'word/comments.xml', (xml) =>
    normalizeFonts(xml.replace(TEXT_PATTERN, (match) => `${match.slice(0, match.indexOf('>') + 1)}</w:t>`)),
  );

  const styledParts = output.filter((entry) =>
    /^word\/(styles|header\d*|footer\d*|footnotes|endnotes)\.xml$/.test(entry.name),
  );
  for (const part of styledParts) {
    storeEntry(output, part.name, normalizeFonts);
  }

  return writeZip(output);
}
