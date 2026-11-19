// Builds the NSA workbook in the company template (On-Call & Night Shift Allowance): an Excel
// table styled TableStyleMedium2 with a blue header row, light-blue banded rows and thin borders,
// one row per employee per date worked. Loaded on demand so exceljs stays out of the main bundle.
const HEADERS = [
  'Emp No.', 'Email ID', 'Name', 'Business', 'Offering Portfolio', 'Service Offering', 'Project Name',
  'Project/ Client WBS', 'Type of Allowance', 'Total Amount (INR)', 'Date Worked(MM/DD/YYYY)',
  'Entity', 'USI Engagement leader Name', 'USI Engagement leader Email ID', 'Remarks (Optional)',
];
const WIDTHS = [14.5, 28.1, 26, 20, 18, 20, 18, 26, 40, 18, 22, 32, 28, 32, 30];

const HEADER_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4472C4' }, bgColor: { argb: 'FF4472C4' } };
const BAND_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9E1F2' }, bgColor: { argb: 'FFD9E1F2' } };
const THIN = { style: 'thin' };
const BORDER = { top: THIN, left: THIN, bottom: THIN, right: THIN };

// "04/03/2026" -> a real date cell value (UTC midnight, so the day never shifts).
function toDate(mmddyyyy) {
  const [m, d, y] = mmddyyyy.split('/').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export async function downloadNsaWorkbook(nsaRows, filename) {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Sheet1');

  const data = [];
  for (const r of nsaRows) {
    const dates = r.date_worked ? r.date_worked.split(', ') : [];
    const perDay = dates.length ? r.total_amount / dates.length : 0;
    const code = r.employee_code ?? '';
    for (const date of dates) {
      // Empty values become genuinely blank cells.
      const blank = (v) => (v === '' || v === undefined ? null : v);
      data.push([
        /^\d+$/.test(code) ? Number(code) : blank(code),
        r.email_id, r.name, blank(r.business), blank(r.offering_portfolio), blank(r.service_offering),
        blank(r.project_name), blank(r.project_wbs), r.type_of_allowance, perDay, toDate(date),
        blank(r.entity), blank(r.usi_leader_name), blank(r.usi_leader_email), null,
      ]);
    }
  }

  // A real Excel table gives the template's native look (header colour, banding, filter buttons).
  // The same fills are also set per cell so viewers that ignore table styles look identical.
  ws.addTable({
    name: 'NightShiftAllowance',
    ref: 'A1',
    headerRow: true,
    totalsRow: false,
    style: { theme: 'TableStyleMedium2', showRowStripes: true },
    columns: HEADERS.map((name) => ({ name, filterButton: true })),
    rows: data.length ? data : [new Array(HEADERS.length).fill(null)],
  });
  ws.columns.forEach((col, i) => { col.width = WIDTHS[i]; });

  ws.getRow(1).eachCell({ includeEmpty: true }, (cell) => {
    cell.fill = HEADER_FILL;
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.border = BORDER;
  });
  for (let i = 0; i < data.length; i++) {
    const row = ws.getRow(i + 2);
    const banded = i % 2 === 0; // first data row is shaded, then every other row
    for (let c = 1; c <= HEADERS.length; c++) {
      const cell = row.getCell(c);
      cell.font = { name: 'Calibri', size: 11 };
      cell.border = BORDER;
      if (banded) cell.fill = BAND_FILL;
    }
    row.getCell(1).alignment = { horizontal: 'left' };
    row.getCell(8).alignment = { horizontal: 'left', vertical: 'middle' };
    row.getCell(11).numFmt = 'mm-dd-yy';
  }

  const buffer = await wb.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
