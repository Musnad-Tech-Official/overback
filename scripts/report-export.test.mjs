import test from 'node:test';
import assert from 'node:assert/strict';
import {adenReportDate,validReportRange,reportCsv,textCell,numberCell} from '../apps/dashboard/src/lib/report-export.ts';
test('Aden date boundary and strict calendar range',()=>{
 assert.equal(adenReportDate(0,Date.parse('2026-12-08T21:01:00Z')),'2026-12-09');
 assert.equal(validReportRange('2026-09-10','2026-12-08','2026-12-08'),true);
 assert.equal(validReportRange('2026-09-09','2026-12-08','2026-12-08'),false);
 for(const [a,b] of [['2026-02-30','2026-03-03'],['2026-12-09','2026-12-09'],['2026-12-08','2026-12-07'],['1999-12-31','2000-01-01'],['2026-1-01','2026-01-01']])assert.equal(validReportRange(a,b,'2026-12-08'),false);
 assert.equal(validReportRange('2024-02-29','2024-02-29','2026-12-08'),true);
});
test('Arabic UTF-8 BOM, quote escaping, formula neutralization and exact decimals',()=>{
 const csv=reportCsv(['اسم الحساب','القيمة'],[[textCell('حساب "تجريبي", أول'),numberCell('9999999999999.123456')],[textCell(' =SUM(A1:A2)'),numberCell('-1000.000001')],[textCell('\t@x'),numberCell('0')]]);
 assert.equal(csv,'\uFEFF"اسم الحساب","القيمة"\r\n"حساب ""تجريبي"", أول",9999999999999.123456\r\n"\' =SUM(A1:A2)",-1000.000001\r\n"\'\t@x",0\r\n');
 for(const v of ['=1+1','1,000','1e3','NaN','Infinity','+123'])assert.throws(()=>reportCsv(['x'],[[numberCell(v)]]));
 assert.throws(()=>reportCsv(['x'],[[textCell('a'),textCell('b')]]));
 assert.equal(reportCsv(['x'],[]),'\uFEFF"x"\r\n');
});
