import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { vuelosRouter } from "./routes/vuelos.js";
import cotizacionRouter from "./routes/cotizacion.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json());

// servir frontend (index.html y renderer.js)
app.use(express.static(path.join(__dirname, "../")));

app.use("/api/vuelos", vuelosRouter);
app.use("/api/cotizacion", cotizacionRouter);

// fallback para SPA
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "../index.html"));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`🚀 Servidor corriendo en puerto ${PORT}`));
