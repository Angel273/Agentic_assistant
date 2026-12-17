import { spawn } from "node:child_process";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
const server = spawn(
  ".venv/bin/uvicorn",
  ["tests.demo:app", "--port", "3113"],
  { stdio: ["ignore", "ignore", "pipe"] },
);
await new Promise((resolve, reject) => {
  server.on("exit", reject);
  server.stderr.on("data", (d) => {
    if (d.toString().includes("Uvicorn running")) resolve();
  });
});
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const p = await browser.newPage({ viewport: { width: 1360, height: 850 } });
p.setDefaultTimeout(4000);
const btn = (name) =>
  p.getByRole("button", { name, exact: true }).first().click();
const fill = (name, value) => p.locator('[name="' + name + '"]').fill(value);
const errors = [];
p.on("response", (r) => {
  if (
    r.status() >= 400 &&
    !(r.status() === 409 && r.url().endsWith("/api/context"))
  )
    errors.push(r.url());
});
p.on("pageerror", (e) => errors.push(e.message));
p.on("console", (m) => {
  if (m.type() === "error") console.log(m.text().slice(0, 200));
});
const tmp = await fs.mkdtemp(os.tmpdir() + "/lumen-");
try {
  await p.goto("http://127.0.0.1:3113");
  await fill("token", "local-test-installation");
  await fill("user", "analista");
  await fill("password", "prueba-segura-123");
  await btn("Crear cuenta");
  await btn("Configuración");
  await fill("key", "fake-token");
  await btn("Conectar Gemini");
  await btn("Guardar");
  await btn("Metodología");
  await fill("text", "Reglas vigentes");
  await fill("steps", "Validar alcance\nPreparar entrega");
  p.once("dialog", (d) => d.accept());
  await btn("Publicar v1");
  await btn("Nueva cuenta");
  await fill("name", "Empresa");
  await p.locator("dialog form .primary").click();
  await p.locator("#project").filter({ hasText: "Empresa" }).waitFor();
  await btn("Nuevo proyecto");
  await fill("name", "Proyecto");
  await fill("content", "Análisis de encuestas");
  await p.locator("dialog form .primary").click();
  await p.locator("#project").filter({ hasText: "Proyecto" }).waitFor();
  await btn("Seguimiento");
  await p.getByText("0 de 2 tareas completadas").waitFor();
  await btn("Completar");
  await p.getByText("1 de 2 tareas completadas").waitFor();
  await btn("Añadir");
  await p.locator("select[name=kind]").selectOption("Aprobación");
  await fill("text", "Revisión de finanzas");
  await btn("Guardar registro");
  await p.getByText("Reportada · Sin evidencia").waitFor();
  await btn("Bitácora");
  await p.getByText(/Aprobación · Revisión de finanzas/).waitFor();
  await btn("Resumen");
  await p.screenshot({ path: "/tmp/board.jpg" });
  await btn("Cerrar");
  await btn("Explorador");
  await fs.mkdir(tmp + "/sql");
  for (const file of [
    "AGENTS.md",
    "sql/agents.md",
    "sql/ventas.md",
    "privado.md",
  ])
    await fs.writeFile(tmp + "/" + file, file);
  await p.locator("[webkitdirectory]").setInputFiles(tmp);
  const entry = (name) =>
    p.locator(".items .entry").filter({ hasText: name }).first();
  await entry("privado.md").waitFor();
  await p.getByTitle("Nueva carpeta", { exact: true }).click();
  await fill("name", "Reportes");
  await btn("Guardar");
  await entry("Reportes").dblclick();
  await btn("Archivo");
  await fill("name", "informe.sql");
  await btn("Guardar");
  await p.locator(".cm-content").click();
  await p.keyboard.type("select 1");
  await p.keyboard.press("Control+s");
  await p.waitForTimeout(300);
  await btn("Consultar");
  await p.locator(".sideChat").waitFor();
  assert.match(
    await p.locator("#composer textarea").inputValue(),
    /informe.sql/,
  );
  await p.getByTitle("Cerrar chat lateral").click();
  await p.locator(".tabsBar button").first().click();
  await entry("informe.sql").click({ button: "right" });
  await p.locator(".flyout").getByText("Renombrar").click();
  await fill("name", "informe2.sql");
  await btn("Guardar");
  await entry("informe2.sql").click();
  p.once("dialog", (d) => d.accept());
  await p.keyboard.press("Delete");
  await entry("informe2.sql").waitFor({ state: "hidden" });
  await btn("Papelera");
  await p.getByText("informe2.sql · Restaurar").click();
  await p.getByText("Papelera vacía").waitFor();
  await p.locator(".crumbs button").nth(1).click();
  await p.screenshot({ path: "/tmp/explorer.jpg" });
  await p.getByTitle("Salir del explorador").click();
  async function send(text) {
    await p.locator("#composer textarea").fill(text);
    await btn("Enviar");
  }
  await send("Anotar acuerdo");
  await btn("Aprobar y guardar");
  await p
    .locator(".review")
    .getByText(/Aprobado/)
    .waitFor();
  await btn("Seguimiento");
  await btn("Registros");
  await p.locator(".event").getByText("Acuerdo registrado").waitFor();
  await btn("Editar");
  await fill("text", "Acuerdo revisado");
  await btn("Guardar registro");
  await p.locator(".event").getByText("Acuerdo revisado").waitFor();
  await btn("Cerrar");
  await btn("Nuevo chat");
  await send("crear Ventas");
  await btn("Aprobar y guardar");
  await btn("Opciones de crear Ventas");
  await fill("title", "Equipo de ventas");
  await btn("Guardar título");
  await p.locator(".thread").getByText("Equipo de ventas").waitFor();
  await btn("Opciones de Equipo de ventas");
  await btn("Fijar");
  await p.locator(".thread .lucide-pin").waitFor();
  await btn("Ventas");
  await send("crear Ayudante");
  await btn("Aprobar y guardar");
  await btn("Ayudante");
  await send("guardar sql/ventas.md");
  await btn("Aprobar y guardar");
  await p.locator("#model").click();
  p.once("dialog", (d) => d.accept());
  await p.getByText("gemini-pro", { exact: false }).last().click();
  await send("cambiar");
  await p.locator(".answer").nth(1).waitFor();
  await btn("Vista previa");
  const frame = p.frameLocator("iframe").first();
  await frame.getByText("Indicador").waitFor();
  assert.equal(await frame.locator("script").count(), 0);
  await btn("Código");
  await btn("Vista previa");
  await btn("Chat general");
  await p.getByText("Modo no estricto", { exact: false }).waitFor();
  await send("genera una consulta SQL aleatoria");
  await p.locator(".meter").filter({ hasText: "234 /" }).waitFor();
  await p.locator(".answer pre").first().waitFor();
  await p.reload();
  await btn("genera una consulta SQL aleatoria");
  await p.locator(".warning").waitFor();
  await p.locator(".meter").filter({ hasText: "234 /" }).waitFor();

  await p.locator(".hljs-keyword").first().waitFor();
  assert.match(await p.locator(".chatCost").innerText(), /0\.000034/);
  await p.locator(".cost summary").click();
  assert.match(await p.locator(".cost").innerText(), /gemini-2.5-flash-lite/);
  await p.locator("#model").click();
  p.once("dialog", (d) => d.accept());
  await p.getByText("gemini-2.5-flash-lite", { exact: false }).last().click();
  await btn("Herramientas");
  await p.getByLabel("Razonamiento ampliado").check();
  await p.getByLabel("Generar tarjeta de código").check();
  await btn("Listo");
  await send("Crea una tarjeta KPI");
  await frame.getByText("Ventas").waitFor();
  assert.equal(
    await frame.locator(".kpi").evaluate((e) => getComputedStyle(e).color),
    "rgb(0, 0, 255)",
  );
  assert.equal(await p.getByText("hidden", { exact: true }).count(), 0);
  await p.waitForTimeout(300);
  await p.screenshot({ path: "/tmp/lumen.jpg" });
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(400);
  await p.screenshot({ path: "/tmp/lumen-phone.jpg" });
  assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
  await btn("Mostrar menú");
  await btn("Equipo de ventas");
  await p.locator(".answer").first().waitFor();
  assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
  await btn("Seguimiento");
  await p.getByText("1 de 2 tareas completadas").waitFor();
  assert.ok(
    await p
      .locator("dialog")
      .evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
  );
  await btn("Cerrar");
  await btn("Mostrar menú");
  await btn("Configuración");
  await btn("Cerrar sesión · analista");
  await p.getByRole("button", { name: "Entrar" }).waitFor();
  assert.deepEqual(errors, []);
  console.log("Browser OK");
} catch (e) {
  console.log((await p.locator("body").innerText()).slice(-900), errors);
  throw e;
} finally {
  server.kill();
  await browser.close();
  await fs.rm(tmp, { recursive: true });
}
