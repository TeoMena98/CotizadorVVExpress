
import {
  js_click,
  js_set_value_and_change,
  esperar_resultados,
  esperar_paneles_habitacion,
} from "./utils.js";
import {
  distribuir_huespedes,
  configurar_habitaciones,
} from "./habitaciones.js";
import {
  distribuir_huespedesAdultos,
  configurar_habitacionesAdultos,
} from "./habitacionesAdultos.js";
import { obtener_info_hotel } from "./detallesHoteles.js";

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

const DESTINOS_IATA = {
  "punta cana": "PUJ",
  "cancún": "CUN",
  "cartagena": "CTG",
  "medellín": "MDE",
  "bogotá": "BOG"
};

export async function buscar_hoteles(
  page,
  DESTINO,
  CHECKIN_ddmmyyyy,
  CHECKOUT_ddmmyyyy,
  ADULTOS,
  NINOS,
  edades_ninos,
  edades_infantes
) {
  const destino_iata = DESTINOS_IATA[DESTINO.toLowerCase()];
  const dest_input = page.locator("input[id$='destinationOnlyAccommodation_input']");
  await dest_input.fill("");
  await dest_input.fill(DESTINO);
  await page.waitForTimeout(800);
  try {
    const opcion_destino = page.locator(
      `//tr[@data-item-value and starts-with(@data-item-value,'Destination::') and contains(@data-item-value,'${destino_iata}')]`
    );
    await opcion_destino.click({ timeout: 3000 });
  } catch (e) {
    await dest_input.press("ArrowDown");
    await dest_input.press("Tab");
  }
  const checkin_input = page.locator("input[id$='departureOnlyAccommodation:input']");
  await js_set_value_and_change(page, checkin_input, CHECKIN_ddmmyyyy);
  await checkin_input.press("Tab");
  const checkout_input = page.locator("input[id$='arrivalOnlyAccommodation:input']");
  await js_set_value_and_change(page, checkout_input, CHECKOUT_ddmmyyyy);
  await checkout_input.press("Tab");
  await page.waitForTimeout(800);
  try {
    if (parseInt(NINOS) < 2) {
      const habitaciones = distribuir_huespedesAdultos(parseInt(ADULTOS), parseInt(NINOS));
      await configurar_habitacionesAdultos(page, habitaciones, edades_ninos, edades_infantes);
    } else {
      const habitaciones = distribuir_huespedes(parseInt(ADULTOS), parseInt(NINOS));
      await configurar_habitaciones(page, habitaciones, edades_ninos, edades_infantes);
    }
  } catch (e) {
    console.log(`[ADVERTENCIA] No se pudo configurar habitaciones: ${e.message}`);
  }
  const buscar_btn = page.locator(
    "//*[self::button or self::a or self::span][contains(translate(., 'BUSCAR', 'buscar'),'buscar')]"
  );
  await js_click(page, buscar_btn);
  try {
    const resultados = await page.locator(".hotel-card, .result-item, div[class*='results']").all();
    return resultados;
  } catch {
    return esperar_resultados(page);
  }
}

export async function activar_filtro(page, label_text) {
  try {
    if (label_text.toLowerCase() === "cancelacion gratis") {
      const container = page.locator(
        `//span[contains(text(), '${label_text}')]/ancestor::div[contains(@class,'ui-selectbooleancheckbox')]`
      );
      const cb_div = container.locator(".ui-chkbox-box").first();
      await page.evaluate(el => el.click(), await cb_div.elementHandle());
    } else if (
      ["solo alojamiento", "alojamiento y desayuno", "media pensión", "pensión completa", "todo incluido"].includes(
        label_text.toLowerCase()
      )
    ) {
      const container = page.locator(
        `//div[@id='mealPlanFilter']//label[contains(text(), '${label_text}')]`
      ).first();
      const cb_div = container.locator(
        "xpath=./preceding-sibling::div[contains(@class,'ui-chkbox')]/div[contains(@class,'ui-chkbox-box')]"
      );
      await page.evaluate(el => el.click(), await cb_div.elementHandle());
    } else {
      const label_elem = page.locator(
        `//div[@id='categoryFilter']//label[contains(text(), '${label_text}')]`
      ).first();
      const cb_div = label_elem.locator(
        "xpath=./preceding-sibling::div[contains(@class,'ui-chkbox')]/div[contains(@class,'ui-chkbox-box')]"
      );
      await page.evaluate(el => el.click(), await cb_div.elementHandle());
    }
    await page.waitForTimeout(800);
  } catch (e) {
    console.log(`[ERROR] No se pudo activar filtro '${label_text}': ${e}`);
  }
}

export async function desactivar_filtro(page, label_text) {
  try {
    const label_elem = page.locator(
      `//div[@id='mealPlanFilter']//label[contains(text(), '${label_text}')]`
    ).first();
    const cb_div = label_elem.locator(
      "xpath=./preceding-sibling::div[contains(@class,'ui-chkbox')]/div[contains(@class,'ui-chkbox-box')]"
    );
    const className = await cb_div.getAttribute("class");
    if (className && className.includes("ui-state-active")) {
      await page.evaluate(el => el.click(), await cb_div.elementHandle());
      await page.waitForTimeout(500);
    } else {
      console.log(`• Filtro ya estaba desactivado: ${label_text}`);
    }
  } catch (e) {
    console.log(`[ERROR] No se pudo desactivar filtro '${label_text}': ${e}`);
  }
}

export async function aplicar_filtros_iniciales(page) {
  const filtros = ["Cancelacion gratis", "5 estrellas", "4 estrellas", "Alojamiento y desayuno"];
  for (const filtro of filtros) {
    await activar_filtro(page, filtro);
  }
  return await esperar_resultados(page);
}

export async function aplicar_filtros_todo_incluido(page) {
  await desactivar_filtro(page, "Alojamiento y desayuno");
  await page.waitForTimeout(5000);
  await activar_filtro(page, "Todo incluido");
  await page.waitForTimeout(5000);

  return await esperar_resultados(page);
}


export async function aplicar_filtros_inicialesCUN(page) {
  const filtros = ["Cancelacion gratis", "4 estrellas", "Alojamiento y desayuno"];
  for (const filtro of filtros) {
    await activar_filtro(page, filtro);
  }
  return await esperar_resultados(page);
}

export async function aplicar_filtros_todo_incluidoCUN(page) {
  await desactivar_filtroCUN(page, "Alojamiento y desayuno");
  await desactivar_filtroCUN(page, "Cancelacion gratis");
  await desactivar_filtroCUN(page, "4 estrellas");

  await page.waitForTimeout(3000);
  await activar_filtro(page, "Todo incluido");
  await page.waitForTimeout(3000);

  return await esperar_resultados(page);
}

export async function aplicar_filtros_todo_incluidoCUN5(page) {
  await activar_filtro(page, "5 estrellas");
  await page.waitForTimeout(3000);

  return await esperar_resultados(page);
}



export async function desactivar_filtroCUN(page, label_text) {
  try {
    const lower = label_text.toLowerCase();
    let cb_div = null;


    // Caso 1: Cancelación gratis
    if (lower === "cancelacion gratis") {
      const container = page.locator(
        `//span[contains(normalize-space(.), '${label_text}')]/ancestor::div[contains(@class,'ui-selectbooleancheckbox')]`
      );
      cb_div = container.locator(".ui-chkbox-box").first();
    }

    // Caso 2: Meal Plan (Alojamiento, Todo incluido, etc.)
    if (!cb_div || (await cb_div.count()) === 0) {
      if (
        ["solo alojamiento", "alojamiento y desayuno", "media pensión", "pensión completa", "todo incluido"].includes(lower)
      ) {
        const label_elem = page.locator(
          `//div[@id='mealPlanFilter']//label[contains(normalize-space(.), '${label_text}')]`
        ).first();
        cb_div = label_elem.locator(
          "xpath=./preceding-sibling::div[contains(@class,'ui-chkbox')]/div[contains(@class,'ui-chkbox-box')]"
        );
      }
    }

    // Caso 3: Category (4 estrellas, 5 estrellas, etc.)
    if (!cb_div || (await cb_div.count()) === 0) {
      const label_elem = page.locator(
        `//div[@id='categoryFilter']//label[contains(normalize-space(.), '${label_text}')]`
      ).first();
      cb_div = label_elem.locator(
        "xpath=./preceding-sibling::div[contains(@class,'ui-chkbox')]/div[contains(@class,'ui-chkbox-box')]"
      );
    }

    if (!cb_div || (await cb_div.count()) === 0) {
      console.log(`• [CUN] No se encontró checkbox para: ${label_text}`);
      return;
    }

    await cb_div.scrollIntoViewIfNeeded();
    const className = await cb_div.getAttribute("class");
    const isActive = className && className.includes("ui-state-active");

    if (isActive) {
      await cb_div.click();
      await page.waitForTimeout(500);
      console.log(`• [CUN] Filtro desactivado: ${label_text}`);
    } else {
      console.log(`• [CUN] Filtro ya estaba desactivado: ${label_text}`);
    }


  } catch (e) {
    console.log(`[ERROR][CUN] No se pudo desactivar filtro '${label_text}': ${e} `);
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

export async function obtener_hoteles_ordenados(page, NINOS) {
  const hoteles = await page.locator("//div[contains(@class,'c-card--accommodation--hotel')]").all();
  const lista = [];

  for (const h of hoteles) {
    try {
      const nombre = (await h.getAttribute("data-hotelname"))?.trim() || "";

      // Filtrar Adults Only si hay niños
      if (NINOS > 0 && nombre.toLowerCase().includes("adults only")) {
        console.log(`Excluido por Adults Only: ${nombre}`);
        continue;
      }

      // Obtener enlace de apertura del hotel
      const enlace = await h.locator(".dev-open-hotel").getAttribute("href");

      lista.push([nombre, enlace, h]); // Igual que en Python: nombre, enlace, Locator

    } catch (e) {
      console.log("Error leyendo hotel:", e);
      continue;
    }
  }
  return lista;
}


export async function buscar_y_agregar_hotel(page, nombre_hotel) {
  try {
    const input_filtro = page.locator("input.nameFilter");
    await input_filtro.fill("");
    await page.waitForTimeout(2000);
    await input_filtro.fill(nombre_hotel);
    await input_filtro.press("Enter");
    await page.waitForTimeout(5000);
    try {
      await page.waitForFunction(() => {
        const hotels = document.querySelectorAll('.c-card--accommodation--hotel');
        const noResult = document.querySelector('.dev-no-result-message');
        return (hotels && hotels.length > 0) || !!noResult;
      }, null, { timeout: 8000 });
    } catch (e) {
      console.log(`[ADVERTENCIA] Timeout esperando resultados para '${nombre_hotel}': ${e}`);
      await input_filtro.fill("");
      await input_filtro.press("Enter");
      return null;
    }

    if (await page.locator(".dev-no-result-message").count() > 0) {
      console.log(`[INFO] No hubo resultados para '${nombre_hotel}' con los filtros actuales.`);
      await input_filtro.fill("");
      await input_filtro.press("Enter");
      await page.waitForTimeout(500);
      return null;
    }

    const lista_filtrada = await obtener_hoteles_ordenados(page, 0);
    if (!lista_filtrada.length) {
      console.log(`[ADVERTENCIA] No se encontró el hotel: ${nombre_hotel}`);
      await input_filtro.fill("");
      await input_filtro.press("Enter");
      return null;
    }

    const h = lista_filtrada[0];
    const info = await obtener_info_hotel(page, h[2]);
    if (!info) {
      await input_filtro.fill("");
      await input_filtro.press("Enter");
      return null;
    }

    const primera = info[0];
    const precio_num = Number.isFinite(Number(primera[2])) ? Number(primera[2]) : parseInt(primera[2], 10);
    const hotel_dict = {
      nombre: h[0],
      habitaciones: [
        {
          habitacion: primera[0],
          plan: primera[1],
          precio_num: Math.trunc(precio_num),
          precio_str: `$${Math.trunc(precio_num).toLocaleString()} COP`,
          cancelacion: primera[3],
        },
      ],
    };

    await input_filtro.fill("");
    await input_filtro.press("Enter");
    await page.waitForTimeout(500);
    console.log(`[OK] Agregado hotel obligatorio: ${hotel_dict.nombre}`);
    return hotel_dict;
  } catch (e) {
    console.log(`[ERROR] Falló búsqueda directa de ${nombre_hotel}: ${e}`);
    return null;
  }
}

