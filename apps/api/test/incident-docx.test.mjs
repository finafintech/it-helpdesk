import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildIncidentDocx } from '../dist/incidents/incident-docx.js';

const incident = {
  reference: 'OPS-2026-007',
  title: 'Payment <gateway> & outage',
  projectName: 'Digital',
  startedAt: '2026-12-09T08:00:00.000Z',
  endedAt: '2026-12-09T09:30:00.000Z',
  systemEffect: 'full_outage',
  customerEffect: 'critical',
  reportStatus: 'closed',
  incidentTypes: ['system'],
  impactLevel: 'highest',
  reputationImpacts: ['customer', 'departments'],
  hasCost: true,
  costAmount: 1250.5,
  notes: 'Checkout failed.',
  preventionNotes: 'Add a backup payment route.',
  createdByName: 'Morgan Agent',
  createdAt: '2026-12-09T08:05:00.000Z',
  relatedTeams: ['finance', 'it'],
  impactAssessment: {
    customer: { impact: 'Customers could not pay.', scope: '25 customers' },
    network: { impact: 'LAPNet route failed.', scope: '1 route' },
  },
};

test('incident export is a DOCX package containing the report values', () => {
  const buffer = buildIncidentDocx(incident);
  assert.equal(buffer.readUInt32LE(0), 0x04034b50, 'starts with a ZIP local header');
  assert.equal(buffer.readUInt32LE(buffer.length - 22), 0x06054b50, 'ends with the ZIP directory');

  const content = buffer.toString('utf8');
  assert.match(content, /\[Content_Types\]\.xml/);
  assert.match(content, /word\/document\.xml/);
  assert.match(content, /word\/header1\.xml/);
  assert.match(content, /word\/footer1\.xml/);
  assert.match(content, /ບົດລາຍງານ/);
  assert.doesNotMatch(content, /\[OPS-YYYY-###\]/);
  assert.doesNotMatch(content, /ເຫດຂັດຂ້ອງການເຊື່ອມຕໍ່ LAPNet/);
  assert.doesNotMatch(content, /Resettlement/);
  assert.match(content, /OPS-2026-007/);
  assert.match(content, /09\/12\/2026 08:00/);
  assert.match(content, /Payment &lt;gateway&gt; &amp; outage/);
  assert.match(content, /Finance, IT/);
  assert.match(content, /Effect to system: Full outage\./);
  assert.match(content, /1,250\.50/);
  assert.match(content, /Checkout failed\./);
  assert.match(content, /Add a backup payment route\./);
  assert.match(content, /Customers could not pay\./);
  assert.match(content, /25 customers/);
  assert.match(content, /LAPNet route failed\./);
  assert.match(content, /1 route/);
  assert.match(content, /☑ ປິດເຫດການແລ້ວ/);
  assert.match(content, /☑ ລະບົບ/);
  assert.match(content, /☑ ຮ້າຍແຮງທີ່ສຸດ/);
  assert.match(content, /☑ ລູກຄ້າ/);
  assert.match(content, /☑ ໜ່ວຍງານຕ່າງໆ/);
  assert.match(content, /w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Phetsarath OT"/);
  assert.doesNotMatch(content, /Phetsarath OT\+Time New Roman/);
  assert.doesNotMatch(content, /w:ascii="Segoe UI Symbol"/);
  assert.equal(content.includes('\uf052'), false);

  // Placeholder list paragraphs must not leave empty bullets or "1. 2. 3." lines.
  const documentXml = content.slice(content.indexOf('<w:document'), content.indexOf('</w:document>'));
  assert.doesNotMatch(documentXml, /<w:numPr>/);
});
