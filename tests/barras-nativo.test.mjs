import test from "node:test";
import assert from "node:assert/strict";

// El lector del navegador se usa primero; si falla, sigue el de respaldo.
globalThis.BarcodeDetector = class {
  static async getSupportedFormats() {
    return ["ean_13", "upc_a", "qr_code"];
  }
  constructor({ formats }) {
    assert.deepEqual(formats, ["ean_13", "upc_a"]);
  }
  async detect() {
    return [{ rawValue: "123456" }, { rawValue: "9788491674313" }];
  }
};
const { decodificar } = await import("../pasaporte/codigos.mjs");

test("El lector nativo se usa antes que el de respaldo y se ignoran valores no válidos", async () => {
  globalThis.document = {
    createElement: () => assert.fail("No debería usar el lienzo"),
  };
  assert.equal(
    await decodificar({ videoWidth: 1280, videoHeight: 720 }, true),
    "9788491674313",
  );
  assert.equal(
    await decodificar({ naturalWidth: 4000, naturalHeight: 3000 }),
    "9788491674313",
  );
});

test("Dos etiquetas válidas no se resuelven por el orden del detector", async (t) => {
  const img = { naturalWidth: 1200, naturalHeight: 800 };
  const detector = t.mock.method(
    BarcodeDetector.prototype,
    "detect",
    async () => [{ rawValue: "889698835886" }, { rawValue: "9788491674313" }],
  );
  assert.equal(
    await decodificar(img, false, { tipo: "comic" }),
    "9788491674313",
  );
  assert.equal(
    await decodificar(img, false, { tipo: "funko" }),
    "0889698835886",
  );
  detector.mock.mockImplementation(async () => [
    { rawValue: "9781401245252" },
    { rawValue: "9788491674313" },
  ]);
  assert.equal(await decodificar(img, false, { tipo: "comic" }), "");
});
