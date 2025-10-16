import express from "express";
import { buscarVuelosService } from "../services/buscarVuelos.js";

const router = express.Router();
let ultimaBusqueda = null;

router.post("/", async (req, res) => {
  const result = await buscarVuelosService(req.body);
  if (result.ok) ultimaBusqueda = { params: req.body, resultados: result.resultados };
  res.json(result);
});

export { router as vuelosRouter, ultimaBusqueda };
