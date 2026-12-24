import test from "node:test";
import assert from "node:assert/strict";
import { motivo, cruzar, gruposMochila } from "../pasaporte/coincidencias.mjs";
const a = {
  nombre: "Andrea León",
  alias: ["Luz"],
  obras: ["El último tren"],
  sagas: ["Cielo azul"],
  fuente: "https://example.org/",
  firma: null,
};
const b = { ...a, nombre: "Pablo", alias: [], firma: "Firma anunciada" };
const e = {
  id: "primavera",
  nombre: "Salón de prueba",
  estado: "CONFIRMADO",
  fechaInicioISO: "2027-03-01",
  fechaFinISO: "2027-03-02",
  avanceInvitados: { edicion: "primavera", nombres: [a.nombre, b.nombre] },
};
const ficha = {
  evento: e.id,
  inicio: e.fechaInicioISO,
  fin: e.fechaFinISO,
  revision: "2027-02-20",
  perfiles: [a, b],
};
const hoy = "2027-02-22";
const datos = { catalogo: [ficha], hoy };
const p = { titulo: "Carta Cielo Azul #5", id: "1", firmada: false };
test("Firma elegida y alias tienen prioridad sobre la saga", () => {
  assert.ok(motivo({ ...p, firma: "andrea LEON" }, a, e.id));
  assert.ok(motivo({ ...p, firma: "Luz" }, a, e.id));
  assert.equal(motivo({ ...p, firma: "Andrea" }, a, e.id), "");
  assert.equal(
    motivo({ ...p, firma: "Pablo", obra: "Cielo azul" }, a, e.id),
    "",
  );
});
test("Admite saga, título y acentos. Evita coincidencias por fragmentos", () => {
  assert.match(motivo(p, a, e.id), /Cielo azul/);
  assert.match(
    motivo({ ...p, obra: "el ultimo tren" }, a, e.id),
    /último tren/,
  );
  assert.equal(motivo({ ...p, obra: "Cielo" }, a, e.id), "");
  assert.equal(motivo({ titulo: "Cielo azulino" }, a, e.id), "");
});
test("Respeta la edición elegida y el estado de firma", () => {
  assert.equal(motivo({ ...p, evento: "otoño" }, a, e.id), "");
  assert.equal(motivo({ ...p, firmada: true }, a, e.id), "");
});
test("Una coincidencia no presupone firma y cada persona solo figura una vez", () => {
  const r = cruzar([e], [p], datos).resultados;
  assert.equal(r.length, 2);
  assert.equal(r[0].persona.firma, null);
  assert.equal(r[0].coincidencias.length, 1);
});
test("Excluye cancelados, cambios de fecha, fuentes pendientes y bajas", () => {
  for (const cambio of [
    { estado: "CANCELADO" },
    { estado: "ORIENTATIVO" },
    { fechaInicioISO: "2027-03-02" },
    { avanceInvitados: undefined },
    { avanceInvitados: { ...e.avanceInvitados, pendiente: true } },
    { avanceInvitados: { ...e.avanceInvitados, nombres: ["Cambio"] } },
    { avanceInvitados: { ...e.avanceInvitados, nombres: [a.nombre] } },
    { avanceInvitados: { ...e.avanceInvitados, nombres: null } },
  ])
    assert.equal(
      cruzar([{ ...e, ...cambio }], [p], datos).resultados.length,
      0,
    );
  assert.equal(
    cruzar([e], [p], { ...datos, hoy: "2027-03-03" }).resultados.length,
    0,
  );
});
test("Marca revisiones antiguas y deja de presentar la firma como actual", () => {
  assert(
    cruzar([e], [p], {
      ...datos,
      hoy: "2027-03-01",
      catalogo: [{ ...ficha, revision: "2027-02-01" }],
    }).resultados.every((r) => r.antigua),
  );
});
test("Mochila por evento sin firmadas ni duplicados", () => {
  const g = gruposMochila(
    [
      { ...p, evento: e.id },
      { ...p, id: "2", evento: e.id, firmada: true },
      { ...p, id: "3", evento: "otra" },
    ],
    [e],
    new Set(["1"]),
    hoy,
  );
  assert.equal(g.length, 1);
  assert.equal(g[0].listas, 1);
  assert.equal(g[0].objetos.length, 1);
});
