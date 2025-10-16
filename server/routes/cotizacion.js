import express from "express";
import { generarCotizacionService } from "../services/generarCotizacion.js";
import { ultimaBusqueda } from "./vuelos.js";

const router = express.Router();

router.post("/", async (req, res) => {
  const result = await generarCotizacionService(req.body, ultimaBusqueda);
  res.json(result);
});

export default router;
