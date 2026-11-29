import { Router } from "express";
import { getGimnasiosCercanos, ownLocation } from "../controllers/gimnasio.controller";
import { requireAuth } from "../middleware/auth.middleware";

const router = Router();

router.get("/cercanos", getGimnasiosCercanos);
router.get("/mi-ubicacion", requireAuth, ownLocation);
router.put("/mi-ubicacion", requireAuth, ownLocation);

export default router;
