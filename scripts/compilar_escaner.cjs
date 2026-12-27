// Desde la raíz, con esbuild y @zxing/library@0.21.3 instalados en NODE_PATH.
// ZXing JS 0.21.3 pasa una cadena inmutable como si fuera un StringBuilder.
// Devolver juntos el desplazamiento y las cifras ya verificadas del suplemento.
const fs = require("node:fs");
const path = require("node:path");
const root = path.dirname(require.resolve("@zxing/library/package.json"));
if (require(path.join(root, "package.json")).version !== "0.21.3")
  throw Error("Revisar el parche del suplemento");
const clases = {
  Reader: "oned/EAN13Reader",
  Source: "RGBLuminanceSource",
  Bitmap: "BinaryBitmap",
  Binarizer: "common/HybridBinarizer",
  Hint: "DecodeHintType",
};
const contents = Object.entries(clases)
  .map(
    ([nombre, modulo]) =>
      "export {default as " + nombre + '} from "./' + modulo + '.js";',
  )
  .join("\n");
require("esbuild")
  .build({
    stdin: { contents, resolveDir: path.join(root, "esm/core") },
    bundle: true,
    format: "esm",
    minify: true,
    legalComments: "none",
    banner: {
      js: "/*! ZXing JS 0.21.3, Copyright ZXing authors, Apache-2.0. Modified EAN-2/5 result propagation for the Pasaporte scanner. See zxing-LICENSE.txt and scripts/compilar_escaner.cjs */",
    },
    outfile: "pasaporte/vendor/zxing.mjs",
    plugins: [
      {
        name: "suplemento",
        setup(build) {
          // Los lectores de suplemento buscan las tablas de paridad en la clase base.
          // Guardar primero los metadatos de precio, porque putAllMetadata reemplaza el mapa.
          build.onLoad({ filter: /\/UPCEANReader\.js$/ }, ({ path }) => {
            const contents = fs
              .readFileSync(path, "utf8")
              .replace(
                "UPCEANReader.L_AND_G_PATTERNS =",
                "AbstractUPCEANReader.L_AND_G_PATTERNS = UPCEANReader.L_AND_G_PATTERNS =",
              )
              .replace(
                "decodeResult.putAllMetadata(extensionResult.getResultMetadata());",
                "",
              )
              .replace(
                "decodeResult.putMetadata(ResultMetadataType.UPC_EAN_EXTENSION",
                "decodeResult.putAllMetadata(extensionResult.getResultMetadata()); decodeResult.putMetadata(ResultMetadataType.UPC_EAN_EXTENSION",
              );
            return { contents };
          });
          build.onLoad(
            { filter: /UPCEANExtension[25]Support\.js$/ },
            ({ path }) => {
              const original = fs.readFileSync(path, "utf8");
              const contents = original
                .replace(
                  "var end = this.decodeMiddle",
                  "var [end,resultString] = this.decodeMiddle",
                )
                .replace("var resultString = result.toString();", "")
                .replace(
                  "return rowOffset;",
                  "return [rowOffset,resultString];",
                );
              if (
                !contents.includes("[end,resultString]") ||
                !contents.includes("[rowOffset,resultString]")
              )
                throw Error("Ha cambiado ZXing");
              return { contents };
            },
          );
        },
      },
    ],
  })
  .catch(() => (process.exitCode = 1));
