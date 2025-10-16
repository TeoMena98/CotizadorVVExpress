import { runCotizacion } from "../../index.js"; // tu lógica original de cotización

export async function generarCotizacionService(params, ultimaBusqueda) {
  try {
    const resultado = await runCotizacion({
      ...params,
      ...ultimaBusqueda,
      jsonFile: "payload.json" // el archivo que genera buscarVuelos.js
    });

    return { ok: true, resultado };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}
