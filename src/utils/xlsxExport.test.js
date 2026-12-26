import { describe, expect, it } from "vitest";
import {
  buildSelectedMaterialsFileName,
  buildSelectedMaterialsWorkbook,
} from "./xlsxExport.js";

const decoder = new TextDecoder();

const readStoredZip = (bytes) => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const files = new Map();
  let offset = 0;

  while (offset + 4 <= bytes.length && view.getUint32(offset, true) === 0x04034b50) {
    const nameLength = view.getUint16(offset + 26, true);
    const extraLength = view.getUint16(offset + 28, true);
    const size = view.getUint32(offset + 18, true);
    const nameStart = offset + 30;
    const dataStart = nameStart + nameLength + extraLength;
    const name = decoder.decode(bytes.subarray(nameStart, nameStart + nameLength));
    files.set(name, decoder.decode(bytes.subarray(dataStart, dataStart + size)));
    offset = dataStart + size;
  }

  return files;
};

describe("buildSelectedMaterialsWorkbook", () => {
  it("writes selected materials into an Excel sheet", () => {
    const bytes = buildSelectedMaterialsWorkbook(
      [
        {
          article: "02.002.003.01",
          name: 'Sylomer <SR> & "18"',
          units: "шт",
          pricePerM2: 0,
          pricePerUnit: 1185.5,
          currencyCode: "RUB",
          region: "msk",
        },
      ],
      { regionLabel: "Москва", updatedAtLabel: "25.12.2026, 20:00" }
    );

    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);

    const files = readStoredZip(bytes);
    expect(files.has("[Content_Types].xml")).toBe(true);
    expect(files.get("xl/workbook.xml")).toContain("Выбранные");

    const sheet = files.get("xl/worksheets/sheet1.xml");
    expect(sheet).toContain("02.002.003.01");
    expect(sheet).toContain("Sylomer &lt;SR&gt; &amp; &quot;18&quot;");
    expect(sheet).toContain("<v>1185.5</v>");
    expect(sheet).toContain("Регион");
    expect(sheet).toContain("Москва");
    expect(sheet).toContain("Дата обновления");
    expect(sheet).toContain("25.12.2026, 20:00");
    expect(sheet).toContain("RUB");
    expect(sheet.match(/Москва/g)).toHaveLength(1);
    expect(sheet).not.toContain(">Регион</t></is></c><c r=\"G4\"");
  });
});

describe("buildSelectedMaterialsFileName", () => {
  it("includes the region and date", () => {
    expect(
      buildSelectedMaterialsFileName("Казань", new Date(2026, 11, 26))
    ).toBe("Выбранные материалы Казань 26.12.2026.xlsx");
  });
});
