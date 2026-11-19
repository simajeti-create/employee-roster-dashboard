// Builds a sample roster file in exactly the format the roster import reads: Deloitte Email ID,
// Employee ID, then one column per day ("1-Nov", "2-Nov", ...). Loaded on demand so exceljs stays
// out of the main bundle. The people in it are made up, so importing the sample as is will just
// list them as "not found in Employees".
const MONTH_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const HEADER_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4472C4' }, bgColor: { argb: 'FF4472C4' } };
const WEEKEND_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F2F2' }, bgColor: { argb: 'FFF2F2F2' } };
const THIN = { style: 'thin' };
const BORDER = { top: THIN, left: THIN, bottom: THIN, right: THIN };

const CODE_FILLS = {
  S1: 'FFDDEBF7',
  S2: 'FFC6E0B4',
  PTO: 'FFFFE699',
  X: 'FFF8CBAD',
  'HALF DAY PTO': 'FFFFF2CC',
};

// year + 1-based month -> the days of that month with their weekday (0 = Sunday).
function daysOf(year, month) {
  const count = new Date(year, month, 0).getDate();
  return Array.from({ length: count }, (_, i) => ({ day: i + 1, dow: new Date(year, month - 1, i + 1).getDay() }));
}

export async function downloadRosterSample(year, month, filename = 'Roster_Import_Sample.xlsx') {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Roster');
  const days = daysOf(year, month);
  const abbr = MONTH_ABBR[month - 1];

  ws.addRow(['Deloitte Email ID', 'Employee ID', ...days.map((d) => `${d.day}-${abbr}`)]);

  // Made-up people showing each code. Weekdays only; weekends are left blank (blank = unchanged).
  // `w` is the weekday number within the month (0 = first weekday), so the examples always land on working days.
  const people = [
    { email: 'first.employee@deloitte.com', code: '10000001', pattern: () => 'S1' },
    { email: 'second.employee@deloitte.com', code: '10000002', pattern: (w) => (w === 6 ? 'PTO' : 'S2') },
    { email: 'third.employee@deloitte.com', code: '10000003', pattern: (w) => (w === 12 ? 'Half Day PTO' : w < 10 ? 'S1' : 'S2') },
    { email: 'fourth.employee@deloitte.com', code: '10000004', pattern: (w) => (w === 0 ? 'X' : '') },
  ];
  const weekdayIndex = new Map();
  days.filter((d) => d.dow !== 0 && d.dow !== 6).forEach((d, w) => weekdayIndex.set(d.day, w));
  for (const p of people) {
    ws.addRow([
      p.email, p.code,
      ...days.map((d) => (weekdayIndex.has(d.day) ? p.pattern(weekdayIndex.get(d.day)) : '')),
    ]);
  }

  ws.columns.forEach((col, i) => { col.width = i === 0 ? 32 : i === 1 ? 14 : 13; });
  ws.views = [{ state: 'frozen', xSplit: 2, ySplit: 1 }];
  ws.eachRow((row, rowNumber) => {
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      cell.border = BORDER;
      cell.font = { name: 'Calibri', size: 11 };
      if (rowNumber === 1) {
        cell.fill = HEADER_FILL;
        cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
        cell.alignment = { horizontal: colNumber > 2 ? 'center' : 'left' };
        return;
      }
      if (colNumber <= 2) return;
      cell.alignment = { horizontal: 'center' };
      const code = String(cell.value ?? '').trim().toUpperCase();
      const dow = days[colNumber - 3].dow;
      if (CODE_FILLS[code]) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: CODE_FILLS[code] }, bgColor: { argb: CODE_FILLS[code] } };
      else if (dow === 0 || dow === 6) cell.fill = WEEKEND_FILL;
    });
  });
  // Employee IDs are stored as text so leading zeros are never lost.
  for (let r = 2; r <= ws.rowCount; r++) ws.getCell(r, 2).alignment = { horizontal: 'left' };

  const info = wb.addWorksheet('Instructions');
  info.columns = [{ width: 22 }, { width: 100 }];
  const lines = [
    ['Columns', 'Deloitte Email ID and Employee ID identify the person (either is enough; Employee ID is tried first). Then one column per day, headed like 1-' + abbr + ', 2-' + abbr + ', ...'],
    ['One month per file', 'All day columns must belong to the same month. Choose the year in the import dialog.'],
    ['S1', 'Day shift. Saved with the S1 start and end times chosen in the import dialog (starts before 17:30).'],
    ['S2', 'Night shift. Saved with the S2 times chosen in the import dialog (starts 17:30 or later). Only S2 counts towards NSA.'],
    ['PTO', 'Public holiday. Saved as an approved day of leave and removes any shift on that day.'],
    ['Half Day PTO', 'Half-day holiday. Saved as an S1 shift (using the S1 times) with a "½ PTO" tag, and as half a day of leave in the hours and leave report. It never counts towards NSA.'],
    ['X', 'Terminated. The employee is marked inactive and any shift on that day is removed.'],
    ['Blank cell', 'Left unchanged, so existing shifts stay as they are.'],
    ['Sample data', 'The four people in the Roster sheet are made up. Replace them with real employees (they must already exist on the Employees page).'],
  ];
  lines.forEach((l, i) => {
    const row = info.addRow(l);
    row.getCell(1).font = { name: 'Calibri', size: 11, bold: true };
    row.getCell(2).alignment = { wrapText: true, vertical: 'top' };
    row.getCell(1).alignment = { vertical: 'top' };
    if (i === 0) row.height = 32;
  });

  const buffer = await wb.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
