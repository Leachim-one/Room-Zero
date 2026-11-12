import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../../');

export function generateAuditSummary() {
  const reportsDir = path.resolve(rootDir, 'docs/exercise-gallery/reports');
  if (!fs.existsSync(reportsDir)) {
    console.error('Reports directory not found.');
    return null;
  }

  const files = fs.readdirSync(reportsDir).filter(f => f.endsWith('.json'));
  const reports = files.map(f => JSON.parse(fs.readFileSync(path.join(reportsDir, f), 'utf8')));

  let passed = 0;
  let failed = 0;

  const categories = {
    slide: 0,
    floorPenetration: 0,
    propPenetration: 0,
    floating: 0,
    jointLimits: 0,
    loopSeam: 0,
    staticCard: 0,
  };

  const rows = [];

  for (const r of reports.sort((a, b) => a.exerciseKey.localeCompare(b.exerciseKey))) {
    if (r.passed) {
      passed++;
    } else {
      failed++;
    }

    const issueTypes = [];
    for (const issue of r.issues || []) {
      if (issue.includes('Pinned Violation')) {
        categories.slide++;
        if (!issueTypes.includes('Contact Drift')) issueTypes.push('Contact Drift');
      } else if (issue.includes('Floor Penetration')) {
        categories.floorPenetration++;
        if (!issueTypes.includes('Floor Penetration')) issueTypes.push('Floor Penetration');
      } else if (issue.includes('Penetration')) {
        categories.propPenetration++;
        if (!issueTypes.includes('Prop Collision')) issueTypes.push('Prop Collision');
      } else if (issue.includes('Floating Athlete')) {
        categories.floating++;
        if (!issueTypes.includes('Floating')) issueTypes.push('Floating');
      } else if (issue.includes('ROM Limit')) {
        categories.jointLimits++;
        if (!issueTypes.includes('ROM Exceeded')) issueTypes.push('ROM Exceeded');
      } else if (issue.includes('Loop Discontinuity')) {
        categories.loopSeam++;
        if (!issueTypes.includes('Loop Seam')) issueTypes.push('Loop Seam');
      } else if (issue.includes('Static Card')) {
        categories.staticCard++;
        if (!issueTypes.includes('Static Amplitude')) issueTypes.push('Static Amplitude');
      }
    }

    const statusPill = r.passed ? '✅ PASS' : '⚠️ FLAG';
    const issuesSummary = r.passed ? 'Zero biomechanical violations' : issueTypes.join(', ');
    const sheetLink = `[View Sheet](file:///c:/Users/ojiom/Desktop/White%20Room/docs/exercise-gallery/sheets/${r.exerciseKey}.png)`;

    rows.push(`| \`${r.exerciseKey}\` | ${r.name} | ${statusPill} | ${issuesSummary} | ${r.fileSizes?.mp4Kb || 0} KB | ${sheetLink} |`);
  }

  return {
    total: reports.length,
    passed,
    failed,
    categories,
    table: rows.join('\n')
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const summary = generateAuditSummary();
  if (summary) {
    console.log(`\n=== BODY FORGE V3 AUDIT SUMMARY ===`);
    console.log(`Total Exercises: ${summary.total}`);
    console.log(`Passed (Zero Violations): ${summary.passed} (${((summary.passed / summary.total) * 100).toFixed(1)}%)`);
    console.log(`Flagged: ${summary.failed}`);
    console.log('Category Counts:', summary.categories);
  }
}
