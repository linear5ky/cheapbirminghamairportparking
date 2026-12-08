import { Router } from "express";
import { agentController } from "../controllers/agentController.js";
import { authenticate } from "../middleware/authMiddleware.js";
import { requirePermission } from "../middleware/requirePermission.js";
import { validateRequest } from "../middleware/validateRequest.js";
import {
  agentIdParamSchema,
  createAgentSchema,
  listAgentsSchema,
  patchAgentSchema
} from "../validators/agentValidators.js";

const router = Router();

router.use(authenticate);

router.get("/", requirePermission("agents:read"), validateRequest(listAgentsSchema), agentController.list);
router.get(
  "/:id",
  requirePermission("agents:read"),
  validateRequest(agentIdParamSchema),
  agentController.getById
);
router.post("/", requirePermission("agents:write"), validateRequest(createAgentSchema), agentController.create);
router.patch(
  "/:id",
  requirePermission("agents:write"),
  validateRequest(patchAgentSchema),
  agentController.update
);
router.delete(
  "/:id",
  requirePermission("agents:write"),
  validateRequest(agentIdParamSchema),
  agentController.remove
);

export default router;
