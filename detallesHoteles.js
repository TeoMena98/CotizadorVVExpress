
// detalles_hoteles.js (versión estable con esperas mejoradas)
import { esperar_paneles_habitacion } from "./utils.js";
import {
    aceptar_cookies,
    aplicar_filtros_iniciales,
    aplicar_filtros_inicialesCUN,
    aplicar_filtros_todo_incluido,
    aplicar_filtros_todo_incluidoCUN,
    aplicar_filtros_todo_incluidoCUN5,
    obtener_hoteles_ordenados,
    buscar_y_agregar_hotel,
    obtener_trm_actual,
    buscar_hoteles,
} from "./hoteles.js";

/**
 * Obtener la información de un hotel en nueva pestaña
 */
// obtener_info_hotel.js
export async function obtener_info_hotel(page, hotelElement, enlace) {
    let hotelPage;
    try {
        console.log("[INFO] Iniciando obtención de info del hotel");

        // Obtener enlace del hotel si no se pasó
        if (!enlace) {
            enlace = await hotelElement.locator(".c-card__button--details").getAttribute("href");
            console.log("[INFO] Enlace obtenido del selector:", enlace);
        }
        if (!enlace) {
            console.log("[ERROR] No se encontró enlace del hotel");
            return [];
        }

        // Abrir nueva pestaña
        [hotelPage] = await Promise.all([
            page.context().waitForEvent("page"),
            page.evaluate((url) => window.open(url, "_blank"), enlace),
        ]);
        console.log("[INFO] Nueva pestaña abierta");

        await hotelPage.waitForLoadState("domcontentloaded");
        await hotelPage.waitForTimeout(1500); // esperar un poco por JS dinámico
        console.log("[INFO] Página cargada completamente");

        const info_habitaciones = [];

        try {
            // Esperar nombre del hotel
            await hotelPage.waitForSelector("#sheethotelName", { timeout: 15000 });
            const hotelName = (await hotelPage.locator("#sheethotelName").textContent())?.trim() || "Nombre no disponible";
            console.log("[INFO] Nombre del hotel:", hotelName);

            // Click en "Ver opciones" si existe
            try {
                const btn_ver_opciones = hotelPage.locator(
                    "a:has-text('Ver opciones'), a:has-text('View options')"
                );
                if (await btn_ver_opciones.count() > 0 && await btn_ver_opciones.isVisible()) {
                    console.log("[INFO] Botón 'Ver opciones' visible, haciendo click");
                    await btn_ver_opciones.click();
                    await hotelPage.waitForTimeout(1500);
                } else {
                    console.log("[INFO] Botón 'Ver opciones' no visible");
                }
            } catch {
                console.log("[WARN] Error al intentar clickear 'Ver opciones'");
            }

            // Esperar paneles de habitaciones
            const ok = await esperar_paneles_habitacion(hotelPage, 15000);
            if (!ok) {
                console.log(`[ADVERTENCIA] No se cargaron habitaciones del hotel: ${hotelName}`);
                return [];
            }

            const habitaciones = hotelPage.locator(".hotelCombinationPanel");
            const panelCount = await habitaciones.count();
            console.log(`[INFO] Cantidad de panels de habitaciones: ${panelCount}`);

            for (let i = 0; i < panelCount; i++) {
                const panel = habitaciones.nth(i);
                try {
                    // ✅ CORRECCIÓN: filtrar <b> correcto y evitar strict mode violation
                    const hab_nombre = await panel
                        .locator(".dev-room b")
                        .filter({ hasNotText: /^x\d+$/ }) // elimina los que son "x1", "x2"
                        .first()
                        .textContent()
                        .catch(() => "");

                    // Plan de comida
                    let planText = "";
                    const planLocator = panel.locator(".dev-mealplan");
                    if (await planLocator.count() > 0) {
                        planText = (await planLocator.first().textContent())?.trim() || "";
                    }

                    // Precio
                    let precioNum = null;
                    const precioLocator = panel.locator(".dev-combination-price p");
                    if (await precioLocator.count() > 0) {
                        const precioTxt = (await precioLocator.first().textContent())?.trim() || "";
                        precioNum = parseFloat(
                            precioTxt.replace("COP", "").replace("$", "").replace(/\./g, "").replace(",", "").trim()
                        ) || null;
                    }

                    // Cancelación
                    let cancelacion = "No especificada";
                    const cancelEl = panel.locator(".freecancellation b, span.u-font-style--italic");
                    if (await cancelEl.count() > 0) {
                        cancelacion = (await cancelEl.first().textContent())?.trim() || "No especificada";
                    }

                    if (hab_nombre && precioNum)
                        info_habitaciones.push([hab_nombre, planText, precioNum, cancelacion]);
                } catch (e) {
                    console.log("[WARN] Error procesando habitación:", e.message);
                    continue;
                }
            }

            console.log("[INFO] Información de habitaciones recopilada:", info_habitaciones);
            // ✅ CORRECCIÓN: Nunca devolver null (así evitas el error .map of null)
            return info_habitaciones;

        } finally {
            if (hotelPage && !hotelPage.isClosed()) {
                await hotelPage.close();
                await page.bringToFront();
                console.log("[INFO] Pestaña hotel cerrada");
            }
        }
    } catch (e) {
        console.log("[ERROR] Falló la obtención de info del hotel:", e.message);
        if (hotelPage && !hotelPage.isClosed()) {
            await hotelPage.close();
            await page.bringToFront();
        }
        return [];
    }
}





export function mostrar_hoteles_legible(hoteles_info, nombre_hotel = "Hotel") {
    if (hoteles_info && Array.isArray(hoteles_info[0])) {
        hoteles_info = hoteles_info.flat();
    }

    hoteles_info.slice(0, 1).forEach((hab, idx) => {
        try {
            const [nombre_hab, plan, precio, cancelacion_full] = hab;
            const cancelacion_linea =
                cancelacion_full
                    .split("\n")
                    .find((line) => line.toLowerCase().includes("cancel")) || "";
            console.log(
                `[${idx + 1}] ${nombre_hab} - ${plan} - ${precio} - ${cancelacion_linea}`
            );
        } catch (e) {
            console.log(`[ERROR] No se pudo mostrar la habitación: ${hab} -> ${e}`);
        }
    });
}

export async function main(page, options) {
    const {
        URL,
        DESTINO,
        ORIGEN,
        CHECKIN_ddmmyyyy,
        CHECKOUT_ddmmyyyy,
        ADULTOS,
        NINOS,
        noches,
        edades_ninos = [],
        edades_infantes = []
    } = options;

    // --------- Navegar a la URL ---------
    await page.goto(URL, { waitUntil: "load" });
    await aceptar_cookies(page);
    await buscar_hoteles(
        page,
        DESTINO,
        CHECKIN_ddmmyyyy,
        CHECKOUT_ddmmyyyy,
        ADULTOS,
        NINOS,
        edades_ninos,
        edades_infantes
    );

    await page.waitForFunction(() => {
        const el = document.querySelector("div.dev-incremental-completed");
        return el && el.textContent.includes("Búsqueda completada");
    });

    if (DESTINO == "CUN") {
        await aplicar_filtros_inicialesCUN(page);
    } else {
        await aplicar_filtros_iniciales(page);
    }
    let lista_hoteles = await obtener_hoteles_ordenados(page, NINOS);

    if (NINOS > 0) {
        lista_hoteles = lista_hoteles.filter(
            (h) => !h[0].toLowerCase().includes("adults only")
        );
    }

    const trm_actual = await obtener_trm_actual();
    let datos = null;
    let hoteles_todo_incluido = [];

    if (lista_hoteles.length > 0) {
        const hotel_base = await obtener_info_hotel(page, lista_hoteles[0][2], lista_hoteles[0][1]);

        const adicionales = [];

        for (const h of lista_hoteles.slice(1, 3)) {
            const info = await obtener_info_hotel(page, h[2], h[1]);
            if (info) {
                adicionales.push({ nombre: h[0], info });
            } else {
                console.log(`[ADVERTENCIA] No se pudo obtener info del hotel: ${h[0]}`);
            }
        }


        datos = {
            destino: DESTINO,
            checkin: CHECKIN_ddmmyyyy,
            checkout: CHECKOUT_ddmmyyyy,
            adultos: ADULTOS,
            ninos: NINOS,
            TRM: trm_actual,
            hotel_base: {
                nombre: lista_hoteles[0][0],
                habitaciones: hotel_base.map((hab) => ({
                    habitacion: hab[0],
                    plan: hab[1],
                    precio_num: parseInt(hab[2], 10),
                    precio_str: `$${parseInt(hab[2], 10).toLocaleString()} COP`,
                    cancelacion: hab[3],
                })),
            },
            hoteles_adicionales: adicionales.map((h) => ({
                nombre: h.nombre,
                habitaciones: h.info.map((hab) => ({
                    habitacion: hab[0],
                    plan: hab[1],
                    precio_num: parseInt(hab[2], 10),
                    precio_str: `$${parseInt(hab[2], 10).toLocaleString()} COP`,
                    cancelacion: hab[3],
                })),
            })),
        };

        const valor_persona = hotel_base[0][2];
        const valor_total = valor_persona * (ADULTOS + NINOS);

        datos.valor_persona = `$${valor_persona.toLocaleString()} COP`;
        datos.valor_total = `$${valor_total.toLocaleString()} COP`;

        const nro_personas = ADULTOS + NINOS;
        const asistencia = 1.2 * nro_personas * noches * trm_actual * 1.15;
        const valor_total_con_asistencia = valor_total + asistencia;

        datos.asistencia = `$${Math.trunc(asistencia).toLocaleString()} COP`;
        datos.valor_total_con_asistencia = `$${Math.trunc(valor_total_con_asistencia).toLocaleString()} COP`;
    } else {
        console.log("[ERROR] No se encontraron hoteles tras aplicar filtros iniciales.");
        return null;
    }

    // === TODO INCLUIDO ===
    if (DESTINO == "CUN") {
        await aplicar_filtros_todo_incluidoCUN(page);
    } else {
        await aplicar_filtros_todo_incluido(page);
    }
    let lista_ti = await obtener_hoteles_ordenados(page, NINOS);

    if (lista_ti.length > 0) {
        let hoteles_todo_incluido = [];
        if (DESTINO === "CUN") {
            // 1️⃣ Los 3 más económicos
            const tres_mas_baratos = lista_ti.slice(0, 3);
            for (const h of tres_mas_baratos) {
                const info = await obtener_info_hotel(page, h[2]);
                if (!info) continue;
                const primera = info[0];
                hoteles_todo_incluido.push({
                    nombre: h[0],
                    habitaciones: [
                        {
                            habitacion: primera[0],
                            plan: primera[1],
                            precio_num: parseInt(primera[2], 10),
                            precio_str: `$${parseInt(primera[2], 10).toLocaleString()} COP`,
                            cancelacion: primera[3],
                        },
                    ],
                });
            }

            // 2️⃣ RIU más económico (general)
            const riu_general = await buscar_y_agregar_hotel(page, "riu");
            if (riu_general) hoteles_todo_incluido.push(riu_general);

            // 3️⃣ RIU más económico entre los específicos
            const riu_especificos = [
                "riu caribe",
                "riu península",
                "riu ventura",
                "riu américas",
                "riu kukulkan",
                "riu cancun",
            ];

            let hoteles_encontrados = [];

            for (const nombre of riu_especificos) {
                const riu_hotel = await buscar_y_agregar_hotel(page, nombre);
                if (riu_hotel) {
                    hoteles_encontrados.push(riu_hotel);
                }
            }

            if (hoteles_encontrados.length > 0) {
                const hotel_mas_barato = hoteles_encontrados.reduce((min, h) =>
                    h.precio < min.precio ? h : min
                );
                hoteles_todo_incluido.push(hotel_mas_barato);
            }

            // 4️⃣ Iberostar
            const iberostar = await buscar_y_agregar_hotel(page, "iberostar");
            if (iberostar) hoteles_todo_incluido.push(iberostar);

            // 5️⃣ Hard Rock
            const hardrock = await buscar_y_agregar_hotel(page, "hard rock hotel cancun");
            if (hardrock) hoteles_todo_incluido.push(hardrock);

            // 6️⃣ Ava Resort
            const ava = await buscar_y_agregar_hotel(page, "ava resort");
            if (ava) hoteles_todo_incluido.push(ava);

            // 7️⃣ Completar con los más baratos 5 estrellas
            if (hoteles_todo_incluido.length < 10) {
                await aplicar_filtros_todo_incluidoCUN5(page);
                await page.waitForTimeout(3000); // asegurar que cargó la lista filtrada

                const lista5 = await obtener_hoteles_ordenados(page, NINOS);
                console.log("⭐ Lista tras aplicar filtro 5 estrellas:", lista5.map(h => h[0]));

                for (const h of lista5) {
                    if (hoteles_todo_incluido.length >= 10) break;
                    if (hoteles_todo_incluido.some(x => x.nombre.toLowerCase() === h[0].toLowerCase()))
                        continue;

                    // ✅ Solo hoteles 5 estrellas
                    if (h[1] && !/5/.test(h[1])) continue;

                    const info = await obtener_info_hotel(page, h[2]);
                    if (!info) continue;

                    const primera = info[0];
                    hoteles_todo_incluido.push({
                        nombre: h[0],
                        habitaciones: [
                            {
                                habitacion: primera[0],
                                plan: primera[1],
                                precio_num: parseInt(primera[2], 10),
                                precio_str: `$${parseInt(primera[2], 10).toLocaleString()} COP`,
                                cancelacion: primera[3],
                            },
                        ],
                    });
                }
            }
            function normalizarNombre(nombre) {
                return nombre
                    .toLowerCase()
                    .replace(/hotel|all inclusive|resort|-/g, "") // elimina términos comunes
                    .replace(/\s+/g, " ") // colapsa espacios múltiples
                    .trim();
            }


            // 🔹 Hard Rock Riviera Maya
            try {
                console.log("🟢 Abriendo modal de modificación de viaje...");

                const botonModificar = page.locator('#openComposeModalButton');
                await botonModificar.waitFor({ state: 'visible', timeout: 10000 });
                await botonModificar.click();
                await page.waitForTimeout(2000);

                console.log("🟢 Configurando destino: Hard Rock Riviera Maya");

                const dest_input = page.locator("#modal-init-compositor-all\\:destinationOnlyAccommodation_input");
                await dest_input.waitFor({ state: "visible", timeout: 10000 });

                await dest_input.fill("");
                await dest_input.fill("Hard Rock Riviera Maya");
                await page.waitForTimeout(800);
                try {
                    const opcion_destino = page.locator("//tr[@data-item-value and starts-with(@data-item-value,'Destination::')]");
                    await opcion_destino.first().click({ timeout: 3000 });
                    console.log("✅ Opción de destino seleccionada correctamente");
                } catch {
                    console.warn("⚠️ No se encontró la opción exacta, aplicando fallback...");
                    await dest_input.press("ArrowDown");
                    await dest_input.press("Tab");
                }

                await page.waitForTimeout(1500);
                const botonBuscar = page.locator("a.dev-button-startTrip");
                await botonBuscar.waitFor({ state: 'visible', timeout: 20000 });
                await botonBuscar.click();


                console.log("✅ Se lanzó búsqueda para 'Hard Rock Riviera Maya'");

                await Promise.race([
                    page.waitForURL(/accommodation\/master-\d+/, { timeout: 30000 }),
                    page.waitForSelector('.dev-combination-price p', { timeout: 30000 }),
                ]);

                await page.waitForLoadState('domcontentloaded');
                await page.waitForTimeout(2000);

                console.log("🔍 Extrayendo todas las habitaciones del Hard Rock Riviera Maya...");

                const infoHotel = await obtener_info_hotel(page, null, page.url());

                if (infoHotel && infoHotel.length > 0) {
                    console.log(`[INFO] Información del hotel recopilada correctamente`);

                    const nombreHotel = (await page.locator("#sheethotelName").textContent())?.trim() || "Hard Rock Riviera Maya";

                    const hotelHRM = {
                        nombre: nombreHotel,
                        habitaciones: infoHotel.map(hab => ({
                            habitacion: hab[0],
                            plan: hab[1],
                            precio_num: parseInt(hab[2], 10),
                            precio_str: `$${parseInt(hab[2], 10).toLocaleString()} COP`,
                            cancelacion: hab[3],
                        })),
                    };

                    // ✅ Asegurarse que se agregue al mismo arreglo global
                    if (!Array.isArray(hoteles_todo_incluido)) {
                        hoteles_todo_incluido = [];
                    }

                    hoteles_todo_incluido.push(hotelHRM);
                    console.log(`🏨 ${nombreHotel} agregado correctamente a hoteles_todo_incluido ✅`);

                    // ✅ Guardar también en datos
                    const primeraHab = hotelHRM.habitaciones[0];
                    datos.hardrock_riviera_maya = {
                        nombre: hotelHRM.nombre,
                        precio_num: primeraHab.precio_num,
                        precio_str: primeraHab.precio_str,
                        enlace: page.url(),
                    };
                }

                // ✅ Ajuste final — proteger los 7 grupos obligatorios
                const nombresObligatorios = [
                    // 3 más económicos
                    ...hoteles_todo_incluido.slice(0, 3).map(h => h.nombre.toLowerCase()),
                    // Riu general y específico
                    "riu",
                    "iberostar",
                    "hard rock hotel cancun",
                    "ava resort",
                    "hard rock riviera maya"
                ];

                // Eliminar duplicados
                hoteles_todo_incluido = hoteles_todo_incluido.filter(
                    (h, i, arr) =>
                        arr.findIndex(x => x.nombre.toLowerCase() === h.nombre.toLowerCase()) === i
                );

                // Si faltan, completar con 5⭐
                if (hoteles_todo_incluido.length < 10) {
                    await aplicar_filtros_todo_incluidoCUN5(page);


                    const lista5 = await obtener_hoteles_ordenados(page, NINOS);

                    for (const h of lista5) {
                        if (hoteles_todo_incluido.length >= 10) break;

                        // Evita duplicados
                        if (hoteles_todo_incluido.some(x => x.nombre.toLowerCase() === h[0].toLowerCase()))
                            continue;

                        const info = await obtener_info_hotel(page, h[2]);
                        if (!info) continue;

                        const primera = info[0];
                        hoteles_todo_incluido.push({
                            nombre: h[0],
                            habitaciones: [
                                {
                                    habitacion: primera[0],
                                    plan: primera[1],
                                    precio_num: parseInt(primera[2], 10),
                                    precio_str: `$${parseInt(primera[2], 10).toLocaleString()} COP`,
                                    cancelacion: primera[3],
                                },
                            ],
                        });
                    }
                }
                const nombresProtegidos = nombresObligatorios.map(normalizarNombre);

                // Si sobran más de 10, eliminar solo los no obligatorios
                while (hoteles_todo_incluido.length > 10) {
                    const idx = hoteles_todo_incluido.findIndex(h => {
                        const nombreNorm = normalizarNombre(h.nombre);
                        return !nombresProtegidos.some(p => nombreNorm.includes(p));
                    });

                    if (idx !== -1) {
                        console.log(`🧹 Eliminando no obligatorio: ${hoteles_todo_incluido[idx].nombre}`);
                        hoteles_todo_incluido.splice(idx, 1);
                    } else break;
                }

                // Orden final por precio
                hoteles_todo_incluido.sort(
                    (a, b) => a.habitaciones[0].precio_num - b.habitaciones[0].precio_num
                );

                datos.hoteles_todo_incluido = hoteles_todo_incluido.slice(0, 10);

                console.log("🔥 Resultado final hoteles_todo_incluido:", datos.hoteles_todo_incluido.map(h => h.nombre));
                return datos;

            } catch (error) {
                console.error("❌ Error al modificar el viaje o extraer precio del Hard Rock Riviera Maya:", error);
            }
        } else {
            // 1) Agregar hoteles hasta 10 por precio
            for (const h of lista_ti) {
                if (hoteles_todo_incluido.length >= 10) break;
                if (hoteles_todo_incluido.some((ht) => ht.nombre.toLowerCase() === h[0].toLowerCase()))
                    continue;

                const info = await obtener_info_hotel(page, h[2]);
                if (!info) continue;

                const primera = info[0];
                hoteles_todo_incluido.push({
                    nombre: h[0],
                    habitaciones: [
                        {
                            habitacion: primera[0],
                            plan: primera[1],
                            precio_num: parseInt(primera[2], 10),
                            precio_str: `$${parseInt(primera[2], 10).toLocaleString()} COP`,
                            cancelacion: primera[3],
                        },
                    ],
                });
            }

            // 2) Validar hoteles obligatorios
            const marcas_objetivo = [
                ["riu republica", "riu palace"],
                ["palladium"],
                ["ocean blue and sand", "ocean el faro"],
                ["grand sirenis"],
                ["hard rock"],
                ["nickelodeon"]
            ];
            const obligatorios_flat = new Set(marcas_objetivo.flat());

            for (const grupo of marcas_objetivo) {
                const ya_esta = hoteles_todo_incluido.some(h =>
                    grupo.some(nombre => h.nombre.toLowerCase().includes(nombre))
                );
                if (ya_esta) continue;

                for (const nombre of grupo) {
                    const hotel_obligatorio = await buscar_y_agregar_hotel(page, nombre);

                    // Validación Adults Only si hay niños
                    if (hotel_obligatorio && NINOS > 0 && hotel_obligatorio.nombre.toLowerCase().includes("adults only")) {
                        console.log(`[INFO] Se omitió ${hotel_obligatorio.nombre} por ser Adults Only (hay niños).`);
                        continue;
                    }

                    if (hotel_obligatorio && !hoteles_todo_incluido.some(h => h.nombre.toLowerCase() === hotel_obligatorio.nombre.toLowerCase())) {
                        if (hoteles_todo_incluido.length >= 10) {
                            // Buscar hoteles no obligatorios para reemplazar
                            const no_obligatorios = hoteles_todo_incluido.filter(h =>
                                ![...obligatorios_flat].some(o => h.nombre.toLowerCase().includes(o))
                            );
                            if (no_obligatorios.length > 0) {
                                no_obligatorios.sort((a, b) => a.habitaciones[0].precio_num - b.habitaciones[0].precio_num);
                                const eliminado = no_obligatorios[no_obligatorios.length - 1];
                                hoteles_todo_incluido = hoteles_todo_incluido.filter(h => h !== eliminado);
                                console.log(`[INFO] Reemplazado ${eliminado.nombre} por obligatorio ${hotel_obligatorio.nombre}`);
                            } else {
                                hoteles_todo_incluido.sort((a, b) => a.habitaciones[0].precio_num - b.habitaciones[0].precio_num);
                                const eliminado = hoteles_todo_incluido.pop();
                                console.log(`[INFO] Reemplazado ${eliminado.nombre} (obligatorio) por ${hotel_obligatorio.nombre}`);
                            }
                        }
                        hoteles_todo_incluido.push(hotel_obligatorio);
                        break;
                    }
                }
            }

            // 3) Rellenar hasta 10 si faltan
            if (hoteles_todo_incluido.length < 10) {
                for (const h of lista_ti) {
                    if (hoteles_todo_incluido.length >= 10) break;
                    if (hoteles_todo_incluido.some(ht => ht.nombre.toLowerCase() === h[0].toLowerCase()))
                        continue;

                    const info = await obtener_info_hotel(page, h[2]);
                    if (!info) continue;

                    const primera = info[0];
                    hoteles_todo_incluido.push({
                        nombre: h[0],
                        habitaciones: [
                            {
                                habitacion: primera[0],
                                plan: primera[1],
                                precio_num: parseInt(primera[2], 10),
                                precio_str: `$${parseInt(primera[2], 10).toLocaleString()} COP`,
                                cancelacion: primera[3],
                            },
                        ],
                    });
                }
            }

            // 4) Ordenar por precio y limitar a 10
            hoteles_todo_incluido.sort((a, b) => a.habitaciones[0].precio_num - b.habitaciones[0].precio_num);
            datos.hoteles_todo_incluido = hoteles_todo_incluido.slice(0, 10);

            return datos;
        }
    } else {
        console.log("[ERROR] No se encontraron hoteles tras aplicar filtros todo incluido.");
        return datos;
    }
}


