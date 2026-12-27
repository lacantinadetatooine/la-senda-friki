import test from "node:test";
import assert from "node:assert/strict";
import { secciones } from "../pasaporte/coleccion.mjs";
import { buscarLocal } from "../pasaporte/codigos.mjs";
import { datosComic } from "../pasaporte/comics.mjs";
import { tipoVisible, fichaGuardada, portadaAlternativa } from "../pasaporte/biblioteca.mjs";

test("Las novelas antiguas conservan firmas y se separan de los cómics", () => {
  const filas = ["9788416090105", "9788416543854", "9788411610810"].map(codigo => {
    const [f] = buscarLocal(codigo);
    return {tipo:"comic", titulo:f.titulo, comic:datosComic(f), firmada:true, firma:f.creditos[0][0]};
  });
  const antes = JSON.stringify(filas);
  const [[grupo, libros]] = secciones(filas, {tipo:"libro", estado:"firmada"});
  assert.equal(grupo, "Libros");
  assert.deepEqual(libros.map(p => p.firma), ["James Luceno","Timothy Zahn"]);
  assert.equal(secciones(filas, {tipo:"comic"})[0][1].length, 1);
  assert.equal(JSON.stringify(filas), antes);
});
test("Un libro manual y un cambio de sección sobreviven al guardado", () => {
  const p = {tipo:"comic", titulo:"Libro sin ISBN", comic:fichaGuardada(null, true)};
  assert.equal(tipoVisible(p),"libro");
  p.titulo = "Ejemplo (novela)";
  p.comic = fichaGuardada(p.comic, false);
  assert.equal(tipoVisible(p),"comic");
  assert.equal(tipoVisible({tipo:"comic",titulo:"Orgullo y prejuicio (Novela gráfica)"}),"comic");
  assert(portadaAlternativa("Civil War II 01 (Portada alternativa 2)"));
  assert(!portadaAlternativa("Civil War"));
});
