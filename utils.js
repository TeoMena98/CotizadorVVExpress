// utils.js
import fs from "fs";
import os from "os";
import path from "path";
import { chromium } from "playwright";
import nunjucks from "nunjucks";

export async function js_click(page, locator) {
    const elementHandle = await locator.elementHandle();
    if (elementHandle) {
        await page.evaluate((el) => el.click(), elementHandle);
    }
}

export async function js_set_value_and_change(page, locator, value) {
    const elHandle = await locator.elementHandle();
    if (!elHandle) throw new Error("No se pudo obtener el elementHandle");

    await page.evaluate(({ el, val }) => {
        el.value = val;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
    }, { el: elHandle, val: value }); // ✅ pasamos un solo objeto
}

export async function esperar_resultados(page, timeout = 10000) {
    try {
        await page.waitForFunction(
            () =>
                document.querySelectorAll("div.hotel, div.result").length > 0,
            { timeout }
        );
        return await page.locator("div.hotel, div.result").all();
    } catch {
        console.log("[ERROR] No se cargaron resultados a tiempo.");
        return [];
    }
}

export function resource_path(relative_path) {
    const basePath = process.cwd();
    return path.join(basePath, relative_path);
}

export function parse_vuelo(texto, tipo) {
    const vuelo = {};
    const regex = new RegExp(
        `${tipo}:\\s*([^\\n-]*)\\s*-\\s*Aerolínea:\\s*([^\\n-]*)\\s*-\\s*Salida:\\s*([^\\n]*)\\s*Llegada:\\s*([^\\n-]*)\\s*-\\s*Duración:\\s*([^\\n-]*)\\s*-\\s*Tipo:\\s*(.*)`,
        "i"
    );
    const match = texto.match(regex);
    if (match) {
        vuelo.fecha = match[1].trim();
        vuelo.aerolinea = match[2].trim();
        vuelo.hora_salida = match[3].trim();
        vuelo.hora_llegada = match[4].trim();
        vuelo.duracion = match[5].trim();
        vuelo.tipo = match[6].trim();
    } else {
        vuelo.fecha = "";
        vuelo.aerolinea = "";
        vuelo.hora_salida = "";
        vuelo.hora_llegada = "";
        vuelo.duracion = "";
        vuelo.tipo = "";
    }
    return vuelo;
}

const env = new nunjucks.Environment();

env.addFilter("formatCOP", function (num) {
    if (typeof num !== "number") num = parseFloat(num);
    if (isNaN(num)) return num;

    // Redondeo al millar hacia arriba
    const redondeado = Math.ceil(num / 1000) * 1000;

    return redondeado.toLocaleString("es-CO", {
        style: "currency",
        currency: "COP",
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
    });
});

function renderTemplateString(template, data) {
    return env.renderString(template, data);
}

export async function generar_pdf(datos, telefono) {
    const plantilla = resource_path(path.join("templates", "Prueba.html"));
    let template_html = fs.readFileSync(plantilla, "utf-8");

    const reemplazos = {
        "Banner.png": "assets/Banner.png",
        "Vuelos.png": "assets/Vuelos.png",
        "Hoteles.png": "assets/Hoteles.png",
        "Alimentación.png": "assets/Alimentación.png",
        "Traslados.png": "assets/Traslados.png",
        "Asistencia.png": "assets/Asistencia.png",
        "Concierge.png": "assets/Concierge.png",
        "Vuelos seleccionados.png": "assets/Vuelos seleccionados.png",
        "Condiciones.png": "assets/Condiciones.png",
        "Equipo.png": "assets/Equipo.png",
        "./fonts/Caros.otf": "fonts/Caros.otf",
        "./fonts/Caros Medium.otf": "fonts/Caros Medium.otf",
        "./fonts/Caros Bold.otf": "fonts/Caros Bold.otf",
    };

    
    for (const [original, ruta_relativa] of Object.entries(reemplazos)) {
        const ruta_absoluta = resource_path(ruta_relativa).replace(/\\/g, "/");
        template_html = template_html.replaceAll(original, ruta_absoluta);
    }

    // === REEMPLAZAR VARIABLES DE VUELOS DIRECTAMENTE ===
    template_html = template_html
        .replaceAll("{{ vuelos.ida.fecha }}", datos.vuelos.ida.fecha)
        .replaceAll("{{ vuelos.ida.aerolinea }}", datos.vuelos.ida.aerolinea)
        .replaceAll("{{ vuelos.ida.salida }}", datos.vuelos.ida.salida)
        .replaceAll("{{ vuelos.ida.llegada }}", datos.vuelos.ida.llegada)
        .replaceAll("{{ vuelos.ida.duracion }}", datos.vuelos.ida.duracion)
        .replaceAll("{{ vuelos.ida.tipo }}", datos.vuelos.ida.tipo)
        .replaceAll("{{ vuelos.regreso.fecha }}", datos.vuelos.regreso.fecha)
        .replaceAll("{{ vuelos.regreso.aerolinea }}", datos.vuelos.regreso.aerolinea)
        .replaceAll("{{ vuelos.regreso.salida }}", datos.vuelos.regreso.salida)
        .replaceAll("{{ vuelos.regreso.llegada }}", datos.vuelos.regreso.llegada)
        .replaceAll("{{ vuelos.regreso.duracion }}", datos.vuelos.regreso.duracion)
        .replaceAll("{{ vuelos.regreso.tipo }}", datos.vuelos.regreso.tipo);

    // Render final del HTML (puedes seguir usando tu renderTemplateString si hace otros reemplazos)
    const resultado_html = renderTemplateString(template_html, datos);

    const tmpHtmlPath = path.join(os.tmpdir(), `cotizacion_${Date.now()}.html`);
    fs.writeFileSync(tmpHtmlPath, resultado_html, "utf-8");

    const telefono_limpio = (telefono || "0000").replace(/\D/g, "");
    const ruta_pdf = path.join(
        path.join(os.homedir(), "Documents"),
        `cotizacion_${telefono_limpio}.pdf`
    );

    const browser = await chromium.launch();
    const page = await browser.newPage();
    await page.goto(`file:///${tmpHtmlPath}`, { waitUntil: "load" });

    const contentHeight = await page.evaluate(() => {
        const body = document.body;
        const html = document.documentElement;
        return Math.max(
            body.scrollHeight, body.offsetHeight,
            html.clientHeight, html.scrollHeight, html.offsetHeight
        );
    });

    await page.pdf({
        path: ruta_pdf,
        width: "1320px",
        height: `${contentHeight - 1350}px`,
        printBackground: true,
    });

    await browser.close();
    fs.unlinkSync(tmpHtmlPath);

    console.log(`Cotización generada en: ${ruta_pdf}`);
    return ruta_pdf;
}

export async function esperar_paneles_habitacion(page, timeout = 15000) {
    try {
        await page.waitForFunction(
            () => document.querySelectorAll(".hotelCombinationPanel").length > 0,
            { timeout }
        );
        return true;
    } catch {
        return false;
    }
}

export async function aceptar_cookies(page) {
    try {
        const boton_cookies = page.locator(
            "//button[contains(translate(., 'ACEPTAR', 'aceptar'), 'aceptar') or contains(., 'Aceptar todas')]"
        );
        if (await boton_cookies.isVisible({ timeout: 3000 })) {
            await boton_cookies.click();
            await page.waitForTimeout(500);
        }
    } catch {
        console.log("No apareció el banner de cookies.");
    }
}

export async function obtener_trm_actual() {
    const fecha_hoy = new Date().toISOString().split("T")[0];
    const url = `https://trm-colombia.vercel.app/?date=${fecha_hoy}`;
    try {
        const resp = await fetch(url);
        if (resp.ok) {
            const data = await resp.json();
            if (data?.data?.success) {
                return parseFloat(data.data.value);
            }
        }
    } catch { }
    console.log("No se encontró la TRM, usando 1 como fallback");
    return 1;
}
