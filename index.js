// index.js (ESM, equivalente a main.py en Python)
import { chromium } from "playwright";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { generar_pdf, parse_vuelo } from "./utils.js";
import { main } from "./detallesHoteles.js";
import dns from "dns/promises";
import Swal from 'sweetalert2';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function hayInternet() {
    try {
        await dns.lookup("google.com");
        return true;
    } catch {
        return false;
    }
}

function ensureListFromArg(x) {
    if (!x) return [];
    if (typeof x === "string") {
        try {
            return JSON.parse(x);
        } catch {
            const num = parseInt(x, 10);
            return isNaN(num) ? [] : [num];
        }
    }
    if (Array.isArray(x)) return x;
    return [x];
}

// Helper para formatear fechas como en Python: DD/MM/YYYY
function formatDateDDMMYYYY(date) {
    const d = String(date.getDate()).padStart(2, "0");
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const y = date.getFullYear();
    return `${d}/${m}/${y}`;
}

function parseLocalDate(str) {
    // str = "2025-11-14"
    const [year, month, day] = str.split("-").map(Number);
    return new Date(year, month - 1, day); // mes en base 0
}

export async function runCotizacion({
    jsonFile,
    fechaIda,
    fechaRegreso,
    adultos,
    ninos,
    infantes,
    destino,
    origen,
    edadesNinosArg,
    edadesInfantesArg,
    telefono
}) {
    const salidaLogs = [];
    function log(msg) {
        salidaLogs.push(String(msg));
    }

    // ----------- LEER JSON (payload) -----------
    let payload = {};
    try {
        const raw = fs.readFileSync(jsonFile, "utf-8");
        payload = JSON.parse(raw);
    } catch (e) {
        const err = `❌ Error al leer JSON: ${e.message}`;
        log(err);
        return { error: err, logs: salidaLogs.join("\n") };
    }

    const contenidoSalida = payload.resumen || "";
    const precioRaw = String(payload.precio || "0");
    const precioVuelo = parseInt(precioRaw.replace(/[^\d]/g, ""), 10) || 0;
    const precioVueloStr = `$${precioVuelo.toLocaleString("es-CO")} COP`;

    // ----------- NORMALIZAR TIPOS -----------
    adultos = parseInt(adultos, 10);
    ninos = parseInt(ninos, 10);
    infantes = parseInt(infantes, 10);
    const edadesNinos = ensureListFromArg(edadesNinosArg);
    const edadesInfantes = ensureListFromArg(edadesInfantesArg);

    // ----------- FECHAS COMO DD/MM/YYYY -----------
    let CHECKIN_ddmmyyyy, CHECKOUT_ddmmyyyy, noches;
    try {


        const checkinDate = parseLocalDate(fechaIda);
        const checkoutDate = parseLocalDate(fechaRegreso);


        CHECKIN_ddmmyyyy = formatDateDDMMYYYY(checkinDate);
        CHECKOUT_ddmmyyyy = formatDateDDMMYYYY(checkoutDate);

        noches = Math.floor((checkoutDate - checkinDate) / (1000 * 60 * 60 * 24));
    } catch (e) {
        const err = `❌ Error al parsear fechas: ${e.message}`;
        log(err);
        return { error: err, logs: salidaLogs.join("\n") };
    }

    if (!(await hayInternet())) {
        await Swal.fire({
            icon: 'error',
            title: '❌ Sin conexión',
            text: 'No hay conexión a internet',
            confirmButtonText: 'Salir'
        });
        window.close(); // Cierra la ventana del renderer
        // o en main process: app.quit();
    }
    // ----------- LANZAR NAVEGADOR -----------
    const browser = await chromium.launch({ headless: false });
    const page = await browser.newPage();

    let datos = null;
    try {
        datos = await main(page, {
            URL: "https://viajavipco.paquetedinamico.com/accommodation/onlyAccommodationAvail.xhtml?tripId=1&availPosition=1",
            DESTINO: destino,
            ORIGEN: origen,
            CHECKIN_ddmmyyyy,
            CHECKOUT_ddmmyyyy,
            ADULTOS: adultos,
            NINOS: ninos,
            noches,
            edades_ninos: edadesNinos,
            edades_infantes: edadesInfantes
        });

        if (!datos) {
            log("❌ No se generó ninguna cotización.");
            await browser.close();
            return { error: "No se generó ninguna cotización.", logs: salidaLogs.join("\n") };
        }

        // ----------- AGREGAR INFO DE VUELOS -----------
        datos.vuelo_ida = parse_vuelo(contenidoSalida, "Vuelo de ida");
        datos.vuelo_regreso = parse_vuelo(contenidoSalida, "Vuelo de regreso");

        datos.contenido_salida = contenidoSalida;
        datos.precio_vuelo = precioVuelo;
        datos.precio_vuelo_str = precioVueloStr;
        datos.noches = payload.noches || noches;
        datos.origen = origen;
        datos.destino = destino;


        datos.vuelos = {
            ida: {
                fecha: payload.ida?.fecha || "",
                aerolinea: payload.ida?.aerolinea || "",
                salida: payload.ida?.salida || "",
                llegada: payload.ida?.llegada || "",
                duracion: payload.ida?.duracion || "",
                duracionEscala: payload.ida?.duracionEscala || "",
                escalaIATA: payload.ida?.escalaIATA || "",
                escalaCiudad: payload.ida?.escalaCiudad || "",
                tipo: payload.ida?.tipo || "",
                origen: payload.ida?.origen || "",
                destino: payload.ida?.destino || ""
            },
            regreso: {
                fecha: payload.regreso?.fecha || "",
                aerolinea: payload.regreso?.aerolinea || "",
                salida: payload.regreso?.salida || "",
                llegada: payload.regreso?.llegada || "",
                duracion: payload.regreso?.duracion || "",
                duracionEscala: payload.regreso?.duracionEscala || "",
                escalaIATA: payload.regreso?.escalaIATA || "",
                escalaCiudad: payload.regreso?.escalaCiudad || "",
                tipo: payload.regreso?.tipo || "",
                origen: payload.regreso?.origen || "",
                destino: payload.regreso?.destino || ""
            },
            precio: payload.precio || ""
        };


        // ----------- GENERAR PDF -----------
        try {
            const pdfPath = await generar_pdf(datos, telefono);
            log(`✅ PDF generado correctamente en: ${pdfPath}`);
        } catch (e) {
            log("[ERROR] Error generando PDF, vuelve a intentarlo");
            console.error("Detalles técnicos:", e);
        }
    } catch (e) {
        log("[ERROR] Vuelve a intentarlo");
        console.error("Detalles técnicos:", e);
        await browser.close();
        return { error: String(e), logs: salidaLogs.join("\n") };
    }

    await browser.close();
    return { datos, logs: salidaLogs.join("\n") };
}
