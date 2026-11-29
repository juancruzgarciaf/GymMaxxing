import { Request, Response } from "express";
import * as gimnasioService from "../services/gimnasio.service";
import { pool } from "../db";

export const ownLocation = async (req: Request, res: Response) => {
  try {
    const id = req.authUser!.id;
    const user = await pool.query("SELECT tipo_usuario FROM usuario WHERE id = $1", [id]);
    if (user.rows[0]?.tipo_usuario?.trim().toLowerCase() !== "gimnasio") {
      return res.status(403).json({ error: "Solo las cuentas de gimnasio pueden editar su ubicación" });
    }
    if (req.method === "GET") return res.json(await gimnasioService.getOwnLocation(id));
    const { latitud, longitud } = req.body ?? {};
    if (typeof latitud !== "number" || !Number.isFinite(latitud) || latitud < -90 || latitud > 90 ||
        typeof longitud !== "number" || !Number.isFinite(longitud) || longitud < -180 || longitud > 180) {
      return res.status(400).json({ error: "Coordenadas inválidas" });
    }
    await gimnasioService.saveOwnLocation(id, latitud, longitud);
    return res.json({ latitud, longitud });
  } catch (error) {
    console.error("ERROR UBICACION GIMNASIO:", error);
    return res.status(500).json({ error: "No se pudo procesar la ubicación" });
  }
};

export const getGimnasiosCercanos = async (req: Request, res: Response) => {
  try {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);

    if (req.query.lat == null || req.query.lng == null) {
      return res.status(400).json({
        error: "lat y lng son obligatorios",
      });
    }

    if (Number.isNaN(lat) || Number.isNaN(lng)) {
      return res.status(400).json({
        error: "lat y lng deben ser numeros validos",
      });
    }

    const gimnasios = await gimnasioService.getGimnasiosCercanos(lat, lng);
    return res.json(gimnasios);
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      error: "Error obteniendo gimnasios cercanos",
    });
  }
};
