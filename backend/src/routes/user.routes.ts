import { Router } from "express";
import { optionalAuth, requireAuth } from "../middleware/auth.middleware";
import {
  searchUsers,
  getTrends,
  getAthletes,
  getUserProfile,
  getUserProfileByUsername,
  getFollowers,
  getFollowing,
  getSuggestedUsers,
  followUser,
  unfollowUser,
  getFeed,
  searchUserTrainings,
  updateUser,
  uploadProfilePhoto,
  getUsuarios,
  getUsuarioPorId
} from "../controllers/user.controller";
import { createImageUpload } from "../middleware/upload.middleware";

const router = Router();
const profilePhotoUpload = createImageUpload("profiles");

router.get("/search", searchUsers);
router.get("/trends", getTrends);
router.get("/atletas", getAthletes);
router.get("/profile/:username", optionalAuth, getUserProfileByUsername);
router.get("/:id/profile", optionalAuth, getUserProfile);
router.get("/:id/followers", getFollowers);
router.get("/:id/following", getFollowing);
router.get("/:id/suggestions", getSuggestedUsers);
router.get("/:id/trainings/search", optionalAuth, searchUserTrainings);
router.get("/:id/feed", getFeed);
router.post("/:id/follow", followUser);
router.delete("/:id/follow", unfollowUser);
router.get("/", getUsuarios);
router.get("/:id", getUsuarioPorId);
router.put("/:id", requireAuth, updateUser);
router.post("/:id/photo", requireAuth, profilePhotoUpload.single("image"), uploadProfilePhoto);

export default router;
