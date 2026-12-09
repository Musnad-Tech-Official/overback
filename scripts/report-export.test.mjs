import test from 'node:test';
import assert from 'node:assert/strict';
import {adenReportDate,validReportRange,reportCsv,textCell,numberCell,inventoryExportParams} from '../apps/dashboard/src/lib/report-export.ts';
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

test('inventory exports accept only explicit bounded pages and known modes',()=>{
 const parse=s=>inventoryExportParams(new URLSearchParams(s));
 assert.deepEqual(parse('kind=alerts&mode=expiry&days=60&page=2'),{kind:'alerts',mode:'expiry',days:60,page:2});
 assert.deepEqual(parse('kind=reconciliation&mode=differences&page=0'),{kind:'reconciliation',mode:'differences',page:0,onlyDifferences:true});
 assert.deepEqual(parse('kind=reconciliation&mode=all&page=10000'),{kind:'reconciliation',mode:'all',page:10000,onlyDifferences:false});
 for(const s of ['kind=alerts&mode=expiry&days=14&page=0','kind=alerts&mode=unknown&days=30&page=0','kind=reconciliation&mode=all&page=-1','kind=reconciliation&mode=all&page=10001','kind=reconciliation&mode=all','kind=reconciliation&mode=all&page=1.5','kind=other&mode=all&page=0'])assert.equal(parse(s),null);
});

import {reportPresets} from '../apps/dashboard/src/lib/report-export.ts';
test('report presets obey Aden midnight, leap years and inclusive ranges',()=>{const p=reportPresets(Date.parse('2024-02-29T21:00:00Z'));assert.deepEqual(p.find(x=>x.key==='previous'),{key:'previous',label:'الشهر السابق',from:'2024-02-01',to:'2024-02-29'});assert.equal(p.find(x=>x.key==='today').from,'2024-03-01');assert.equal(p.find(x=>x.key==='week').from,'2024-02-24');assert.ok(p.every(x=>validReportRange(x.from,x.to,'2024-03-01')));const jan=reportPresets(Date.parse('2026-01-01T00:00:00Z'));assert.equal(jan.find(x=>x.key==='previous').from,'2025-12-01')});
