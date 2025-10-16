import buscarVuelos from "../../buscarVuelos.js"; // tu archivo actual

export async function buscarVuelosService(params) {
  try {
    const {
      fechaIda,
      fechaRegreso,
      adultos,
      ninos,
      infantes,
      edadesNinos,
      origen,
      destino
    } = params;

    const resultados = await buscarVuelos(
      fechaIda,
      fechaRegreso,
      adultos,
      ninos,
      infantes,
      edadesNinos,
      origen,
      destino
    );

    return { ok: true, resultados };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}
